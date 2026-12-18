---
{
  "id": "issue-begn0kf8hl",
  "title": "Align createMockTask defaults (desiredCredits: 1.0)",
  "status": "done",
  "priority": 20,
  "created_at": "2026-03-02T14:59:35.094322635+00:00",
  "modified_at": "2026-03-02T14:59:35.101175640+00:00",
  "resolved_at": "2026-03-02T14:59:35.101171824+00:00",
  "tags": [
    "task"
  ]
}
---

## Close Reason

Obsolete: createMockTask was a TypeScript helper that no longer exists. Rust test helpers (mock_root, make_test_task, etc.) all take desired_credits as an explicit parameter.
