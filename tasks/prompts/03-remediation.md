# 03 · Verify findings, fix and retest

Resume the approved story as its implementing engineer. Follow [AGENTS.md](../../AGENTS.md). Preserve the original scope. Do not install dependencies, start servers, commit, push, deploy or change Jira.

## Triage before editing

1. Run `git status --short` first. Name files to inspect and likely edits. Compare current changes with the original baseline and preserve unrelated work.
2. Recover the approved plan, acceptance criteria, latest findings and applicable [contracts](../../docs/developer/README.md). If plan approval is missing, return to [Development](01-development.md) before editing.
3. Check each finding against the production path and tests. Assign VALID, PARTIALLY VALID, INVALID or REQUIRES CLARIFICATION. Explain disagreements using evidence. For manual QA failures, assign a stable QA ID and record the reproduction steps.
4. Prioritise confirmed critical and high issues. Ask before expanding scope. Keep optional improvements separate.

## Fix and verify

- Reproduce the problem with meaningful input. Add a regression test where appropriate. Record the baseline when practical.
- Fix the root cause with the smallest coherent edit. Preserve earlier working behaviour. Update relevant documentation if the contract changes.
- Follow [Testing](../../docs/developer/testing.md). Rerun affected tests and required builds in repository order. Check related regressions, then run `git diff --check`, `git diff --cached --check` and `git status --short`.
- Inspect all story changes including untracked files. After three unsuccessful attempts at the same issue, report the blocker instead of retrying the same approach.

## Report and request fresh review

| Finding ID | Assessment and evidence | Change or reason declined | Verification | Remaining risk |
| --- | --- | --- | --- | --- |
| … | … | … | … | … |

Include exact commands, failures and unverified items. Finish with a standalone block for a fresh chat.

```text
Follow AGENTS.md and tasks/prompts/02-review.md in re-review mode.
Original story and verbatim acceptance criteria with IDs:
Approved scope and pre-existing edits to exclude:
Complete story file list and relevant contracts:
Previous findings and dispositions by ID:
Changes since review and actual validation results:
Remaining uncertainties:
Verify each prior finding independently and check the full story for regressions.
```

Wait for the new verdict. Only proceed to [Acceptance](04-acceptance.md) after approval.
