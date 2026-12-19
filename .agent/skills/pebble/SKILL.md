---
name: pebble
description: Track work with the `pebble` CLI. Use when asked to file, add, update or close a pebble (task or issue), when choosing what to work on next, when continuing a task by ID (`issue-...`), when saving a plan or research for later, when handing off to another session, and when you find out-of-scope work worth recording.
---

# Pebble

Tasks are markdown files in `docs/pebble/active/` and `docs/pebble/archive/`. A task should hold enough context for a fresh agent to continue from its ID alone.

## Rules

- Never hand-edit the frontmatter. Change it with `pebble update`.
- Edit the body freely. `pebble show <ID> --path-only` prints the file's path, relative to `docs/pebble/`.
- Browse with plain `pebble list` and `pebble search`. Their `--json` output includes every task body and is very large.
- Use `--json` for `next`, `show`, and scripts. Plain output omits priority.
- Run `pebble check` after changing tasks. If only task files changed, skip `just verify`.

## File a task without losing your place

1. Search first: `pebble search "term"`. It covers open tasks only, so use `grep -ril "term" docs/pebble/archive` for closed ones.
2. File it with the evidence you have now, then return to what you were doing.

Pass the body on stdin with a quoted heredoc, so the shell leaves backticks and `$` alone:

```bash
pebble add "Failed saves are reported as successful" --priority 10 --tag bug --body - <<'BODY'
## Problem

What is wrong, and the evidence: file paths, errors, PRs, how to reproduce it.

## Decisions

What is already settled, and why.

## State

What is done, and what is in progress on which branch.

## Tasks

- [ ] One concrete action

## Verify

The test or command that proves it works.
BODY
```

Leave out sections that don't apply. Priority runs from `0` (highest) to `99`. `--append-body -` on `pebble update` also reads stdin.

## Choose the next task

```bash
pebble next --json           # highest-ranked ready task
pebble next --limit 5        # a short list to choose from
pebble list --is-ready       # everything ready
```

Take the top-ranked task unless the user names one. First check that it isn't already finished on `main`; if it is, close it and pick again. Then mark it started:

```bash
pebble update <ID> --status in_progress
```

## Save a plan

Keep steps as a checklist in one task. Split a step into its own task only if it has its own dependencies, blocks other work, or will span sessions or PRs.

```bash
pebble add "Child task" --blocks <PARENT_ID>       # the parent waits for this
pebble update <ID> --add-need <PREREQUISITE_ID>    # this waits for the other
```

Record what you learned and what you ruled out, so the next agent doesn't repeat the research.

## Hand off

Before a session ends with work unfinished:

1. Check off finished items, and update Decisions and State.
2. Make the next unchecked item specific enough to start on.
3. Commit the task file, and give the user its ID.

## Finish

Mark the task done in the PR that finishes it:

```bash
pebble update <ID> --status done
```

Use `--status canceled` for work that is no longer wanted, and say why in the body.

## Commands that don't exist

| Instead of      | Use                                |
| --------------- | ---------------------------------- |
| `new`, `create` | `pebble add`                       |
| `ready`         | `pebble list --is-ready`           |
| `done <ID>`     | `pebble update <ID> --status done` |
| `fix`           | `pebble check --fix`               |

For anything else, run `pebble <command> --help`.
