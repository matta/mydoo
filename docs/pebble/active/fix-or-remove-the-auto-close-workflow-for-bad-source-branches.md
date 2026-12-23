---
id: issue-cyhgqwm0uby
title: Fix or remove the auto-close workflow for bad source branches
status: todo
priority: 50
created_at: 2026-12-23T23:42:59.139095+00:00
tags:
  - ci
---

## Problem

`.github/workflows/auto-close-bad-source-prs.yml` has failed at startup on every run since 2026-12-18 (its last success was 2026-11-29). GitHub now blocks `pull_request_target` in public repositories unless an Actions policy allows it. PRs still merge, but the check does nothing.

## Options

No option has been chosen yet.

1. Switch the trigger to `pull_request` (recommended). Its token is read-only for PRs from forks, so it couldn't close those, but none of the first 878 PRs came from a fork.
2. Allow `pull_request_target` with an Actions policy.
3. Delete the workflow. It has only ever closed #354 and #359.
