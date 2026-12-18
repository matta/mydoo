---
{
  "id": "issue-duded1ef",
  "title": "Upgrade @playwright/test to 1.66.1 and un-pin ubuntu-24.04 in CI",
  "status": "todo",
  "priority": 0,
  "created_at": "2026-12-18T05:36:59.892488+00:00",
  "modified_at": "2026-12-18T05:37:21.446587+00:00",
  "tags": [
    "ci",
    "dependencies"
  ]
}
---

## Context

In #708, `build-and-test` in `.github/workflows/ci.yml` was temporarily pinned to `ubuntu-24.04` because `ubuntu-latest` moved to `ubuntu-26.04`, which `@playwright/test@1.58.2` does not support.

## Tasks

- [ ] Upgrade `@playwright/test` in `pnpm-workspace.yaml` and `pnpm-lock.yaml` from `1.58.2` to `1.66.1` (or latest supporting `ubuntu-26.04`).
- [ ] Update `runs-on: ubuntu-24.04` back to `runs-on: ubuntu-latest` in `.github/workflows/ci.yml`.
- [ ] Verify `just test-e2e` and GitHub Actions CI pass on `ubuntu-latest`.
