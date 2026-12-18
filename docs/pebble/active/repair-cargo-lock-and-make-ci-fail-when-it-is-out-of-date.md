---
{
  "id": "issue-mcfbfezr",
  "title": "Repair Cargo.lock and make CI fail when it is out of date",
  "status": "todo",
  "priority": 1,
  "created_at": "2026-12-18T06:02:33.682283+00:00",
  "tags": [
    "ci",
    "dependencies"
  ]
}
---

## Problem

`Cargo.lock` on `main` is inconsistent: its `tempfile` entry depends on `getrandom 0.4.2`, but the file only contains 0.4.4. `cargo metadata --locked` fails with "cannot update the lock file".

Nothing reports this, because most cargo commands in CI and the `justfile` run without `--locked`. Cargo silently repairs the file instead, so CI and deploys can build with different versions than the ones committed. Local builds also leave `Cargo.lock` modified.

## Cause

Two dependency PRs passed CI separately and merged seconds apart on 2026-12-18. #650 replaced `getrandom` 0.4.2 with 0.4.4, and #648 added the reference to 0.4.2. Git merged them without a conflict.

This could happen more often once #735 lets Renovate PRs merge automatically.

## Tasks

- [ ] Repair `Cargo.lock` and commit it.
- [ ] Add a CI step that fails if `Cargo.lock` is out of date, such as `cargo metadata --locked --format-version 1`. Run it before any other cargo command in the checkout, because `cargo tree` in the dioxus-cli step would repair the file first.
- [ ] Do the same in `deploy.yml`, where `cargo tree` also runs before `dx bundle --locked`.
- [ ] Confirm that the Trunk merge queue now rejects a PR that would leave `Cargo.lock` inconsistent.
