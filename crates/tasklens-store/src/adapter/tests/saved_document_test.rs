//! Checks that documents saved by older `automerge` versions still open.
//!
//! Every other test writes and reads a document with the same `automerge`
//! version, so none of them notices when a new version can no longer read what
//! is already stored on people's devices. These tests read binary snapshots
//! that were saved once and then checked in.
//!
//! Each snapshot in `tests/snapshots` is a pair of files:
//!
//! - `<name>.automerge`: the saved document.
//! - `<name>.json`: the [`TunnelState`] it must produce.
//!
//! Never regenerate a snapshot to make a failing test pass. A failure means
//! that existing documents may have become unreadable.
//!
//! To add a snapshot for the `automerge` version in use, name it after that
//! version and run:
//!
//! ```bash
//! SNAPSHOT_NAME=automerge-X.Y.Z cargo test -p tasklens-store save_snapshot -- --ignored
//! pnpm prettier --write crates/tasklens-store/tests/snapshots
//! ```

use std::fs;
use std::path::PathBuf;

use automerge::{ActorId, Automerge};
use tasklens_core::types::{
    Frequency, PlaceID, RepeatConfig, ScheduleType, TaskID, TaskStatus, TunnelState,
};
use tasklens_core::{Action, TaskUpdates};

use crate::adapter::{self, tests::adapter_test_common::init_doc};

fn snapshot_dir() -> PathBuf {
    PathBuf::from(env!("CARGO_MANIFEST_DIR")).join("tests/snapshots")
}

/// Returns the name, saved bytes and expected state of every snapshot.
fn read_snapshots() -> Vec<(String, Vec<u8>, TunnelState)> {
    let mut snapshots = Vec::new();
    for entry in fs::read_dir(snapshot_dir()).expect("snapshot directory should exist") {
        let path = entry.expect("directory entry should be readable").path();
        if path.extension().is_none_or(|ext| ext != "automerge") {
            continue;
        }
        let name = path
            .file_stem()
            .expect("snapshot should have a name")
            .to_string_lossy()
            .into_owned();
        let bytes = fs::read(&path).expect("snapshot should be readable");
        let json = fs::read_to_string(path.with_extension("json"))
            .unwrap_or_else(|e| panic!("{name}: expected state should be readable: {e}"));
        let expected = serde_json::from_str(&json)
            .unwrap_or_else(|e| panic!("{name}: expected state should parse: {e}"));
        snapshots.push((name, bytes, expected));
    }
    assert!(!snapshots.is_empty(), "no snapshots found");
    snapshots
}

fn load(name: &str, bytes: &[u8]) -> Automerge {
    Automerge::load(bytes).unwrap_or_else(|e| panic!("{name}: document should load: {e}"))
}

fn hydrate(name: &str, doc: &Automerge) -> TunnelState {
    adapter::hydrate_tunnel_state_and_heal(doc)
        .unwrap_or_else(|e| panic!("{name}: document should hydrate: {e}"))
}

#[test]
fn test_saved_documents_open_with_their_contents() {
    for (name, bytes, expected) in read_snapshots() {
        let doc = load(&name, &bytes);
        assert_eq!(hydrate(&name, &doc), expected, "{name}: contents changed");
    }
}

#[test]
fn test_saved_documents_survive_an_edit_and_save() {
    for (name, bytes, expected) in read_snapshots() {
        let mut doc = load(&name, &bytes);
        let new_id = TaskID::from("added-after-upgrade");
        adapter::dispatch(
            &mut doc,
            Action::CreateTask {
                id: new_id.clone(),
                parent_id: None,
                title: "Sweep the great hall".to_string(),
            },
        )
        .unwrap_or_else(|e| panic!("{name}: document should be editable: {e}"));

        let reloaded = load(&name, &doc.save());
        let mut state = hydrate(&name, &reloaded);

        let added = state
            .tasks
            .remove(&new_id)
            .unwrap_or_else(|| panic!("{name}: new task should be saved"));
        assert_eq!(added.title, "Sweep the great hall");
        state.root_task_ids.retain(|id| *id != new_id);
        assert_eq!(state, expected, "{name}: an edit changed other contents");
    }
}

/// Builds a document of made-up tasks and returns its saved bytes.
///
/// It covers the parts of the file format that a real document uses: nested
/// tasks, long text, whole and fractional numbers, a deletion, and edits merged
/// from two devices. The bytes are a full save followed by a later incremental
/// one, because devices store documents as both.
fn build_document() -> (Automerge, Vec<u8>) {
    let id = |s: &str| TaskID::from(s);
    let create = |task: &str, parent: Option<&str>, title: &str| Action::CreateTask {
        id: id(task),
        parent_id: parent.map(id),
        title: title.to_string(),
    };
    let update = |task: &str, updates: TaskUpdates| Action::UpdateTask {
        id: id(task),
        updates,
    };
    let run = |doc: &mut Automerge, actions: Vec<Action>| {
        for action in actions {
            adapter::dispatch(doc, action).expect("action should apply");
        }
    };

    let mut laptop = init_doc().expect("document should initialize");
    laptop.set_actor(ActorId::from([1u8; 16]));
    run(
        &mut laptop,
        vec![
            Action::CreatePlace {
                id: PlaceID::from("castle"),
                name: "Castle".to_string(),
                hours: r#"{"mode":"always_open"}"#.to_string(),
                included_places: vec![],
            },
            create("keep", None, "Repair the keep"),
            create("roof", Some("keep"), "Patch the roof"),
            create("gate", Some("keep"), "Oil the gate 🏰"),
            create("moat", None, "Drain the moat"),
            create("feast", None, "Plan the feast"),
            update(
                "keep",
                TaskUpdates {
                    notes: Some("Ask the mason about stone. Señor Núñez knows one. ".repeat(20)),
                    is_sequential: Some(true),
                    place_id: Some(Some(PlaceID::from("castle"))),
                    desired_credits: Some(2.0),
                    credits: Some(1.25),
                    credit_increment: Some(0.5),
                    ..Default::default()
                },
            ),
            update(
                "feast",
                TaskUpdates {
                    schedule_type: Some(ScheduleType::Routinely),
                    repeat_config: Some(Some(RepeatConfig {
                        frequency: Frequency::Weekly,
                        interval: 2,
                    })),
                    lead_time: Some(86_400_000),
                    last_done: Some(Some(1_790_000_000_000)),
                    ..Default::default()
                },
            ),
        ],
    );

    // Edit the same tasks on two devices, then merge.
    let mut phone = laptop.fork();
    phone.set_actor(ActorId::from([2u8; 16]));
    run(
        &mut laptop,
        vec![
            update(
                "roof",
                TaskUpdates {
                    title: Some("Patch the leaking roof".to_string()),
                    importance: Some(0.75),
                    ..Default::default()
                },
            ),
            Action::DeleteTask { id: id("moat") },
        ],
    );
    run(
        &mut phone,
        vec![
            update(
                "roof",
                TaskUpdates {
                    title: Some("Patch the roof before winter".to_string()),
                    importance: Some(1.0),
                    schedule_type: Some(ScheduleType::DueDate),
                    due_date: Some(Some(1_800_000_000_000)),
                    ..Default::default()
                },
            ),
            create("bard", Some("feast"), "Hire a bard"),
        ],
    );
    laptop.merge(&mut phone).expect("documents should merge");

    let mut bytes = laptop.save();
    let saved_heads = laptop.get_heads();
    run(
        &mut laptop,
        vec![
            update(
                "gate",
                TaskUpdates {
                    status: Some(TaskStatus::Done),
                    ..Default::default()
                },
            ),
            Action::MoveTask {
                id: id("bard"),
                new_parent_id: None,
            },
        ],
    );
    bytes.extend(laptop.save_after(&saved_heads));
    (laptop, bytes)
}

/// Writes a new snapshot. See the module documentation for how to run it.
#[test]
#[ignore = "run by hand to save a snapshot with a new automerge version"]
fn save_snapshot() {
    let name = std::env::var("SNAPSHOT_NAME").expect("SNAPSHOT_NAME should be set");
    let path = snapshot_dir().join(format!("{name}.automerge"));
    assert!(!path.exists(), "{name} already exists; never overwrite one");

    let (doc, bytes) = build_document();
    let state = serde_json::to_value(hydrate(&name, &doc)).expect("state should serialize");
    let json = serde_json::to_string_pretty(&state).expect("state should serialize");

    fs::create_dir_all(snapshot_dir()).expect("snapshot directory should be writable");
    fs::write(&path, bytes).expect("snapshot should be writable");
    fs::write(path.with_extension("json"), json).expect("expected state should be writable");
}
