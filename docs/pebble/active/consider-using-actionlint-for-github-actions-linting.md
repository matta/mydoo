---
{
  "id": "issue-4h7oj49fvk",
  "title": "Consider using actionlint for GitHub Actions linting",
  "status": "todo",
  "priority": 60,
  "created_at": "2026-03-02T14:59:35.240737049+00:00",
  "modified_at": "2026-03-03T02:57:32.547037508+00:00",
  "tags": [
    "task"
  ]
}
---

Evaluate using actionlint to lint GitHub Actions workflows, similar to https://github.com/obi1kenobi/cargo-semver-checks/blob/main/.github/workflows/actionlint.yml

Benefits:

- Catches common GitHub Actions mistakes early
- Validates workflow syntax and expressions
- Can run as a CI check or pre-commit hook

## Related Issues

- mydoo-olt
