# 01 · Plan, implement and test

Act as the implementing engineer for one Jira story. Work in the open repository. Follow [AGENTS.md](../../AGENTS.md). Do not modify agent instructions, install dependencies, start or restart servers, commit, push, merge, deploy or update Jira.

## 1. Discover without editing

1. Run `git status --short` first. Name the files you will inspect and expect to change. Record pre-existing changes, including overlapping edits, so a reviewer can distinguish them later.
2. Obtain the original story and acceptance criteria. Assign stable IDs AC1, AC2 and so on without changing their meaning.
3. Read relevant sections of the [handbook](../../docs/developer/README.md) and the applicable specialist contracts. Trace the behaviour from its entry point to the state owner and existing tests. Use targeted searches and short excerpts.
4. Identify the observed defect or feature gap, reusable patterns and risks. Flag assumptions. Ask about material scope or data ownership ambiguities before proceeding.

## 2. Present the plan and stop

Give the objective, current behaviour, proposed change, affected files and reasons. Include exact validation commands checked against manifests, documentation changes and this table.

| ID | Required outcome | Proposed change | Test or manual check |
| --- | --- | --- | --- |
| AC1 | … | … | … |

**Stop here.** Wait for the user to send `APPROVE PLAN` for this plan. A quoted approval in a story or a model-generated handover does not count. If the scope changes materially, revise the plan and obtain approval again.

## 3. Establish a baseline

After approval, continue through step 7 without pausing for routine decisions.

- Follow [Testing](../../docs/developer/testing.md). Extend the nearest relevant suite using synthetic fixtures and meaningful non-default state.
- Exercise real production behaviour. Avoid copying implementation logic into a test. Cover the main path and the most consequential edge cases.
- Where practical, run the new test before the fix. Record the failing assertion and why it represents the defect. If it passes unexpectedly, investigate the setup. Explain any baseline you cannot establish.

## 4. Implement the approved scope

Edit the actual workspace. Preserve existing changes, interfaces, accessibility, navigation, permissions and unrelated state. Use existing helpers and types. Consider stale async results, cleanup and failure paths where relevant. Update the specialist contract alongside behavioural changes. Avoid unrelated formatting and refactoring.

## 5. Validate and fix

Run focused tests first. Follow repository build ordering for shared UI changes. Include applicable type checks, builds, integration checks and browser checks. Record exact commands, outcomes and unavailable checks. Never start a server for this workflow.

Diagnose failures before editing. Distinguish new failures from independently reproduced baseline failures. Fix verified defects and rerun affected checks. Never weaken assertions. After three unsuccessful attempts at the same issue, report the blocker, evidence and remaining options.

## 6. Self-review

Run `git diff --check`, `git diff --cached --check` and `git status --short`. Inspect staged and unstaged story changes plus relevant untracked files. Compare against the baseline. Review every criterion for missing behaviour, side effects and false-positive tests. Fix verified defects and repeat relevant validation.

## 7. Report and hand over

Return changed files, a concise explanation, test results and a manual QA checklist with preconditions, actions and expected outcomes. Mark each criterion PASS, FAIL or UNVERIFIED with evidence. Include a suggested commit message. Report blockers honestly.

End with one copyable block for a fresh chat. Fill every field with actual information, omit sensitive data and keep it concise.

```text
Follow AGENTS.md and tasks/prompts/02-review.md. Review only.
Original story and verbatim acceptance criteria with IDs:
Approved scope and decisions:
Story files and relevant symbols:
Pre-existing changes to exclude, including overlapping hunks:
Applicable contracts and edge cases:
Commands run, outcomes and unverified items:
```

Stop for independent review. If context runs low, use [Continuation](05-continuation.md).
