---
{
  "id": "issue-42cwcehewhw",
  "title": "Failed IndexedDB writes are reported as saved",
  "status": "todo",
  "priority": 1,
  "created_at": "2026-12-18T18:46:41.963388+00:00",
  "tags": [
    "persistence",
    "bug"
  ]
}
---

## Problem

If a write to IndexedDB fails, for example because storage is full, the edit can be lost on the next reload and the app has no way to know.

`SamodStorage::put` in `crates/tasklens-store/src/samod_storage.rs` logs the error and returns normally. The `LocalStorage` trait gives it no way to return an error, so `samod` would treat the write as done and `persisted_heads` would mark the edit as saved.

An aborted transaction may also go unnoticed: check whether `tx.done()` returns an error in that case.

This comes from reading the code while working on #756. It has not been reproduced.

## Tasks

- [ ] Reproduce it: make a write fail, then check `data-persisted-heads` and whether the edit survives a reload.
- [ ] Find out what `samod` does after `put` returns, and whether it ever retries the write.
- [ ] Decide how to handle a failed write, such as retrying it, warning the user, or both.
- [ ] Make sure a failed or aborted write never counts as saved, and add a test for it.
