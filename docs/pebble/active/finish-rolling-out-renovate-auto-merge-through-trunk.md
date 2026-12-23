---
{
  "id": "issue-1cc4etbj",
  "title": "Finish rolling out Renovate auto-merge through Trunk",
  "status": "todo",
  "priority": 2,
  "created_at": "2026-12-18T06:07:35.834701+00:00",
  "tags": [
    "ci",
    "dependencies"
  ]
}
---

## Goal

Renovate labels safe dependency PRs `renovate-merge-queue`. Once the `CI` workflow passes, `.github/workflows/enqueue-renovate-prs.yml` submits labeled Renovate PRs targeting `main` to the Trunk merge queue via Trunk API v2 (`TRUNK_MERGE_QUEUE_API_KEY`). Renovate becomes the only bot that opens dependency PRs. The config and its reasons are in #735 and in the comments in `renovate.json5`.

## Decisions already made

- The label counts as approval. No approving review is needed.
- Updates that need a manual merge still open as PRs on their own. They do not wait for approval on the Dependency Dashboard.
- `automerge` and `autosurgeon` patches merge automatically. Their 0.x minors do not.

## State on 2026-12-18

- #735 (Renovate config), #736 (saved-document test), and `issue-mcfbfezr` (`Cargo.lock` check) are merged on `main`.
- Confirmed on #749: Trunk rejects `trunk-merge-queue-submit` applied by `renovate[bot]` (`Only users that are a part of this repo's Trunk organization or have write permissions to the repo can submit a PR to the queue`) and strips the label.
- Created the `renovate-merge-queue` label on GitHub for the post-CI Trunk v2 workflow (`chore/renovate-trunk-v2-enqueue`).

## State on 2026-12-23

- The first full batch of Renovate PRs merged through the queue, including the lockfile refresh (#856). No Renovate PRs are open.
- New releases now wait 3 days in Cargo (#868) and pnpm (#870) too, because Renovate can't apply a wait to its lockfile refresh.
- GitHub Actions pins now name exact versions (#869), so that a frequently released action such as `taiki-e/install-action` still gets updates despite the wait.

## Tasks

- [x] Finish `issue-mcfbfezr` (the `Cargo.lock` check).
- [x] Merge #735 and #736.
- [x] Create the `renovate-merge-queue` label on GitHub.
- [x] Create a scoped Trunk v2 API key with only **Merge and cancel PRs** permission and store it in the `TRUNK_MERGE_QUEUE_API_KEY` repository secret.
- [x] Merge `chore/renovate-trunk-v2-enqueue` into `main` so `workflow_run` activates for `Enqueue Renovate PRs` (#755).
- [x] Turn off Dependabot security updates while keeping alerts on, because Renovate reads them: `gh api -X DELETE repos/matta/mydoo/automated-security-fixes`. Then close #640 and #667 if they are still open.
- [x] Check that Renovate opens its weekly lockfile PR. None has opened since March 2, most likely because its 10 PR slots were full. #735 exempts it from that limit and puts it first in line.
- [x] After the first lockfile PR merges, check that it includes the fixes from Dependabot's #654 and #682, then close them.
- [ ] Watch the first Renovate PRs after `chore/renovate-trunk-v2-enqueue` merges:
  - Verify that `Enqueue Renovate PRs` submits `renovate-merge-queue` PRs via Trunk API v2 once `CI` succeeds. (Any already-open Renovate PR whose `CI` already passed before receiving `renovate-merge-queue` will need a `CI` re-run, rebase, or `/trunk merge`.)
  - GitHub Actions digest updates must not stay under "Pending Status Checks" on the dashboard (#63) forever. GitHub's rate limit blocked those lookups in the dry run, so only simulated updates were tested. `dtolnay/rust-toolchain@stable` and `trunk-io/analytics-uploader@main` are the likeliest to get stuck, because they follow branches rather than versions.
  - A PR with a major or 0.x minor update must not get the label.
- [ ] Check the next weekly batch (Monday 2026-12-28, 00:00–03:59 UTC). Expect `taiki-e/install-action` v2.90.17 or later, `actions/setup-node` v7.2.0, and a lockfile refresh. This is the first batch under the 3-day waits.
- [ ] Handle the `automerge` 0.13 PR, which Renovate should open around 2027-01-01. Expect CI to fail until `autosurgeon`, `automerge-test` and `samod` support 0.13; none did on 2026-12-23. The `matta/samod` fork then needs work too: `Automerge` no longer implements `SyncDoc`, which `samod-core` uses, and `sync()` now returns a `Result`. Here, `set_actor` now returns a `Result` (two calls in `saved_document_test.rs`). This comes from searching for the changed APIs, not from compiling. See the [release notes](https://github.com/automerge/automerge/blob/main/rust/CHANGELOG.md).

To stop auto-merging at any time, disable the `Enqueue Renovate PRs` workflow in GitHub Actions.
