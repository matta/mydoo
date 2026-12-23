use dioxus::prelude::*;
use futures::StreamExt;
use tasklens_store::doc_id::DocumentId;
use tasklens_store::store::AppStore;

use dioxus_core::Task;

fn format_heads(heads: &[automerge::ChangeHash]) -> String {
    if heads.is_empty() {
        String::new()
    } else {
        heads
            .iter()
            .map(|h| format!("{:?}", h))
            .collect::<Vec<_>>()
            .join(",")
    }
}

/// Track the in-memory and on-disk head state of the active Automerge document.
///
/// Call this hook once from the root component. It requires a
/// `Signal<AppStore>` in context (via `use_context_provider`) and accepts
/// three arguments:
///
/// - `doc_id_signal` — the current document identity. May start as `None`
///   while the document is still being loaded or created.
/// - `memory_heads` — written with a stringified snapshot of the document's
///   change-graph heads after every local or remote mutation. Downstream
///   consumers (e.g. `use_tunnel_state`) subscribe to this value to trigger
///   re-hydration.
/// - `persisted_heads` — written when the storage layer confirms a flush to
///   disk, letting the UI show a "saved" indicator.
///
/// The hook is idle until `doc_id_signal`, `store.current_id`, and
/// `store.handle` all agree on the same document. Once they do it
/// synchronously snapshots the current heads into both output signals and
/// spawns a background task that streams subsequent change and persisted
/// events. If the active document switches, the previous listener is
/// cancelled and a new one is started automatically.
pub(crate) fn use_persistence(
    doc_id_signal: ReadSignal<Option<DocumentId>>,
    mut memory_heads: crate::MemoryHeads,
    mut persisted_heads: crate::PersistedHeads,
) {
    let store = use_context::<Signal<AppStore>>();

    // Acts as a synchronization gate: ensures the UI's requested document ID
    // matches the Store's currently loaded `current_id` and that a valid `handle` exists.
    // Prevents race conditions where the UI requests a doc that isn't loaded yet.
    let ready_id = use_memo(move || {
        let wanted = doc_id_signal();
        let s = store.read();
        match (wanted, s.current_id, &s.handle) {
            (Some(id), Some(cur), Some(_)) if id == cur => Some(id),
            _ => None,
        }
    });

    let mut task_slot: Signal<Option<Task>> = use_signal(|| None);

    // Reacts to `ready_id` changes. When a valid document is fully loaded:
    // 1. Cancels any previous background listeners.
    // 2. Initializes heads signals with current state.
    // 3. Spawns a dedicated task to stream real-time `changes` and `persisted` events
    //    from the Automerge handle, keeping the UI in sync.
    use_effect(move || {
        if let Some(prev) = task_slot.write().take() {
            prev.cancel();
        }

        let Some(id) = *ready_id.read() else {
            return;
        };

        // Use `peek`, not `read`: this effect must re-run only when `ready_id`
        // changes. Every edit goes through `store.write()`, so subscribing to
        // `store` here would re-run the effect on each edit and mark it as
        // persisted (see below) before storage has written it.
        let handle = store
            .peek()
            .handle
            .clone()
            .expect("store.handle is guaranteed by ready_id");

        let initial_heads = handle.with_document(|doc| format_heads(&doc.get_heads()));
        memory_heads.set(initial_heads.clone());
        // We initialize `persisted_heads` to match the current document state,
        // effectively assuming it is already persisted. This might be a temporary
        // lie if the document was just created/injected and hasn't flushed to disk yet,
        // but it initializes the UI in a "clean" state while we wait for confirmation
        // from the storage layer.
        persisted_heads.set(initial_heads);

        let task = spawn(async move {
            let mut changes = handle.changes().fuse();
            let mut persisted_stream = handle.persisted().fuse();

            loop {
                futures::select! {
                    changed = changes.next() => if let Some(changed) = changed {
                        memory_heads.set(format_heads(&changed.new_heads));
                    },
                    persisted = persisted_stream.next() => if let Some(persisted) = persisted {
                        persisted_heads.set(format_heads(&persisted.persisted_heads));
                    },
                    complete => {
                        tracing::debug!("use_persistence: streams completed for doc {}", id);
                        break;
                    }
                }
            }
        });

        task_slot.set(Some(task));
    });
}

#[cfg(test)]
mod tests {
    use super::*;
    use automerge::transaction::Transactable;
    use samod::storage::{LocalStorage, StorageKey};
    use std::cell::RefCell;
    use std::collections::HashMap;
    use std::future::Future;
    use std::pin::Pin;
    use std::rc::Rc;
    use std::sync::{Arc, Mutex};
    use tasklens_core::{Action, types::TaskID};
    use tasklens_store::samod_storage::SamodStorage;
    use tasklens_store::store::AppStore;

    #[derive(Clone)]
    struct TestAppProps {
        repo: samod::Repo,
        handle: samod::DocHandle,
        id: DocumentId,
        captured_heads: Arc<Mutex<String>>,
        captured_persisted: Arc<Mutex<String>>,
        captured_snapshots: Arc<Mutex<Vec<HeadSnapshot>>>,
        /// Receives the component's store signal so tests can mutate the
        /// document the way the app does, through `store.write().dispatch(..)`.
        captured_store: Rc<RefCell<Option<Signal<AppStore>>>>,
    }

    impl PartialEq for TestAppProps {
        fn eq(&self, other: &Self) -> bool {
            self.id == other.id
                && Arc::ptr_eq(&self.captured_heads, &other.captured_heads)
                && Arc::ptr_eq(&self.captured_persisted, &other.captured_persisted)
                && Arc::ptr_eq(&self.captured_snapshots, &other.captured_snapshots)
                && Rc::ptr_eq(&self.captured_store, &other.captured_store)
        }
    }

    #[derive(Clone, PartialEq)]
    struct HeadSnapshot {
        memory: String,
        persisted: String,
    }

    /// In-memory storage whose writes stay pending while the gate is closed,
    /// standing in for an IndexedDB transaction that has not committed yet.
    #[derive(Clone)]
    struct GatedStorage {
        inner: SamodStorage,
        gate: tokio::sync::watch::Receiver<bool>,
    }

    impl LocalStorage for GatedStorage {
        async fn load(&self, key: StorageKey) -> Option<Vec<u8>> {
            self.inner.load(key).await
        }

        async fn load_range(&self, prefix: StorageKey) -> HashMap<StorageKey, Vec<u8>> {
            self.inner.load_range(prefix).await
        }

        async fn put(&self, key: StorageKey, data: Vec<u8>) {
            self.gate
                .clone()
                .wait_for(|open| *open)
                .await
                .expect("gate sender should outlive the test");
            self.inner.put(key, data).await;
        }

        async fn delete(&self, key: StorageKey) {
            self.inner.delete(key).await;
        }
    }

    #[derive(Clone)]
    struct TokioRuntime;
    impl samod::runtime::LocalRuntimeHandle for TokioRuntime {
        fn spawn(&self, future: Pin<Box<dyn Future<Output = ()> + 'static>>) {
            tokio::task::spawn_local(future);
        }

        fn sleep(
            &self,
            duration: std::time::Duration,
        ) -> Pin<Box<dyn Future<Output = ()> + 'static>> {
            Box::pin(tokio::time::sleep(duration))
        }
    }

    #[component]
    fn TestApp(props: TestAppProps) -> Element {
        let doc_id = use_signal(|| Some(props.id));
        let store = use_signal(|| {
            let mut s = AppStore::new();
            s.repo = Some(props.repo.clone());
            s.handle = Some(props.handle.clone());
            s.current_id = Some(props.id);
            s
        });
        use_context_provider(|| store);
        *props.captured_store.borrow_mut() = Some(store);

        let memory_heads_signal = use_signal(String::new);
        let persisted_heads_signal = use_signal(String::new);

        use_persistence(
            doc_id.into(),
            crate::MemoryHeads::new(memory_heads_signal),
            crate::PersistedHeads::new(persisted_heads_signal),
        );

        let heads = memory_heads_signal.read();
        if let Ok(mut lock) = props.captured_heads.lock()
            && *lock != *heads
        {
            *lock = heads.clone();
        }

        let persisted = persisted_heads_signal.read();
        if let Ok(mut lock) = props.captured_persisted.lock()
            && *lock != *persisted
        {
            *lock = persisted.clone();
        }

        if let Ok(mut snapshots) = props.captured_snapshots.lock() {
            let next = HeadSnapshot {
                memory: heads.clone(),
                persisted: persisted.clone(),
            };
            let should_push = snapshots.last().map(|last| *last != next).unwrap_or(true);
            if should_push {
                snapshots.push(next);
            }
        }

        rsx! {
            div { "ready" }
        }
    }

    /// Drive the VirtualDom until `predicate` returns true or timeout expires.
    async fn drive_until(
        dom: &mut VirtualDom,
        timeout: tokio::time::Duration,
        predicate: impl Fn() -> bool,
    ) {
        let deadline = tokio::time::Instant::now() + timeout;
        loop {
            if predicate() {
                return;
            }
            let now = tokio::time::Instant::now();
            if now >= deadline {
                panic!("drive_until timed out after {:?}", timeout);
            }
            let remaining = deadline - now;
            let _ = tokio::time::timeout(remaining, dom.wait_for_work()).await;
            dom.render_immediate_to_vec();
        }
    }

    /// Drive the VirtualDom for a fixed time, for asserting that nothing happens.
    async fn drive_for(dom: &mut VirtualDom, duration: tokio::time::Duration) {
        let deadline = tokio::time::Instant::now() + duration;
        while tokio::time::timeout_at(deadline, dom.wait_for_work())
            .await
            .is_ok()
        {
            dom.render_immediate_to_vec();
        }
    }

    #[tokio::test]
    async fn test_use_persistence_updates() {
        let local = tokio::task::LocalSet::new();
        local
            .run_until(async move {
                let storage = tasklens_store::samod_storage::SamodStorage::new("test", "docs");
                let repo = samod::RepoBuilder::new(TokioRuntime)
                    .with_storage(storage)
                    .load_local()
                    .await;
                let (handle, id) = AppStore::create_new(repo.clone()).await.unwrap();

                let captured_heads = Arc::new(Mutex::new(String::new()));
                let captured_persisted = Arc::new(Mutex::new(String::new()));
                let captured_snapshots = Arc::new(Mutex::new(Vec::new()));
                let heads_clone = captured_heads.clone();
                let persisted_clone = captured_persisted.clone();
                let snapshots_clone = captured_snapshots.clone();

                let mut dom = VirtualDom::new_with_props(
                    TestApp,
                    TestAppProps {
                        repo,
                        handle: handle.clone(),
                        id,
                        captured_heads: heads_clone,
                        captured_persisted: persisted_clone,
                        captured_snapshots: snapshots_clone,
                        captured_store: Rc::default(),
                    },
                );

                dom.rebuild_in_place();

                let timeout = tokio::time::Duration::from_secs(2);

                // Drive effects so the hook subscribes to the document streams.
                let heads_ref = captured_heads.clone();
                drive_until(&mut dom, timeout, || !heads_ref.lock().unwrap().is_empty()).await;

                // Mutate the document.
                handle.with_document(|doc| {
                    let mut tx = doc.transaction();
                    tx.put(automerge::ROOT, "test", "value").unwrap();
                    tx.commit();
                });

                // Record pre-mutation heads so we can detect the change.
                let pre_mutation_heads = captured_heads.lock().unwrap().clone();

                // Drive until heads change from the mutation.
                let heads_ref = captured_heads.clone();
                drive_until(&mut dom, timeout, move || {
                    let h = heads_ref.lock().unwrap();
                    !h.is_empty() && *h != pre_mutation_heads
                })
                .await;

                let heads = captured_heads.lock().unwrap().clone();
                assert!(
                    !heads.is_empty(),
                    "Heads should not be empty after mutation"
                );
            })
            .await;
    }

    #[tokio::test]
    async fn test_use_persistence_initializes_heads_before_stream_updates() {
        let local = tokio::task::LocalSet::new();
        local
            .run_until(async move {
                let storage = tasklens_store::samod_storage::SamodStorage::new("test", "docs");
                let repo = samod::RepoBuilder::new(TokioRuntime)
                    .with_storage(storage)
                    .load_local()
                    .await;
                let (handle, id) = AppStore::create_new(repo.clone()).await.unwrap();

                // Seed one committed change so initial heads are non-empty and stable.
                handle.with_document(|doc| {
                    let mut tx = doc.transaction();
                    tx.put(automerge::ROOT, "seed", "value").unwrap();
                    tx.commit();
                });
                let expected_initial_heads = handle.with_document(|doc| format_heads(&doc.get_heads()));

                let captured_heads = Arc::new(Mutex::new(String::new()));
                let captured_persisted = Arc::new(Mutex::new(String::new()));
                let captured_snapshots = Arc::new(Mutex::new(Vec::<HeadSnapshot>::new()));

                let mut dom = VirtualDom::new_with_props(
                    TestApp,
                    TestAppProps {
                        repo,
                        handle: handle.clone(),
                        id,
                        captured_heads: captured_heads.clone(),
                        captured_persisted: captured_persisted.clone(),
                        captured_snapshots: captured_snapshots.clone(),
                        captured_store: Rc::default(),
                    },
                );
                dom.rebuild_in_place();

                let timeout = tokio::time::Duration::from_secs(2);
                let snapshots_ref = captured_snapshots.clone();
                drive_until(&mut dom, timeout, move || {
                    snapshots_ref
                        .lock()
                        .unwrap()
                        .iter()
                        .any(|snapshot| {
                            !snapshot.memory.is_empty() && !snapshot.persisted.is_empty()
                        })
                })
                .await;

                let first_snapshot = captured_snapshots
                    .lock()
                    .unwrap()
                    .iter()
                    .find(|snapshot| {
                        !snapshot.memory.is_empty() && !snapshot.persisted.is_empty()
                    })
                    .cloned()
                    .expect("expected a non-empty initialization snapshot");
                assert_eq!(
                    first_snapshot.memory, expected_initial_heads,
                    "memory_heads should initialize from current document heads before streaming updates"
                );
                assert_eq!(
                    first_snapshot.persisted, expected_initial_heads,
                    "persisted_heads should initialize from current document heads before streaming updates"
                );
            })
            .await;
    }

    /// Regression test: dispatching through the store signal must not mark the
    /// change as persisted until storage has actually finished writing it.
    #[tokio::test]
    async fn test_persisted_heads_wait_for_storage_write() {
        let local = tokio::task::LocalSet::new();
        local
            .run_until(async move {
                let (gate, gate_rx) = tokio::sync::watch::channel(true);
                let repo = samod::RepoBuilder::new(TokioRuntime)
                    .with_storage(GatedStorage {
                        inner: SamodStorage::new("test", "docs"),
                        gate: gate_rx,
                    })
                    .load_local()
                    .await;
                let (handle, id) = AppStore::create_new(repo.clone()).await.unwrap();

                let captured_heads = Arc::new(Mutex::new(String::new()));
                let captured_persisted = Arc::new(Mutex::new(String::new()));
                let captured_store = Rc::new(RefCell::new(None));
                let mut dom = VirtualDom::new_with_props(
                    TestApp,
                    TestAppProps {
                        repo,
                        handle: handle.clone(),
                        id,
                        captured_heads: captured_heads.clone(),
                        captured_persisted: captured_persisted.clone(),
                        captured_snapshots: Arc::default(),
                        captured_store: captured_store.clone(),
                    },
                );
                dom.rebuild_in_place();

                // Let the hook subscribe and the initial writes settle.
                let settle = tokio::time::Duration::from_millis(100);
                drive_for(&mut dom, settle).await;
                let initial_heads = captured_heads.lock().unwrap().clone();
                assert!(!initial_heads.is_empty());
                assert_eq!(*captured_persisted.lock().unwrap(), initial_heads);

                // Mutate through the store signal while storage is blocked.
                gate.send(false).unwrap();
                let mut store = captured_store.borrow().expect("store captured");
                dom.in_scope(ScopeId::ROOT, || {
                    store.write().dispatch(Action::CreateTask {
                        id: TaskID::new(),
                        parent_id: None,
                        title: "Unsaved".to_string(),
                    })
                })
                .unwrap();
                drive_for(&mut dom, settle).await;

                let new_heads = handle.with_document(|doc| format_heads(&doc.get_heads()));
                assert_ne!(new_heads, initial_heads);
                assert_eq!(*captured_heads.lock().unwrap(), new_heads);
                assert_eq!(
                    *captured_persisted.lock().unwrap(),
                    initial_heads,
                    "persisted_heads must not advance while the write is still pending"
                );

                // Once the write completes, persisted_heads catches up.
                gate.send(true).unwrap();
                let timeout = tokio::time::Duration::from_secs(2);
                drive_until(&mut dom, timeout, || {
                    *captured_persisted.lock().unwrap() == new_heads
                })
                .await;
            })
            .await;
    }
}
