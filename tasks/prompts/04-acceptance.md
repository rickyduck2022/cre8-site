# 04 · Final verification and manual QA

Follow [AGENTS.md](../../AGENTS.md). This phase is read-only. Do not edit files, start servers, commit, push, deploy or update Jira.

## Check the reviewed version

1. Run `git status --short` first and name the files you will inspect. Compare the current story changes, including relevant untracked files, with the reviewed scope. Exclude pre-existing work.
2. Obtain the original story, acceptance criteria, final review verdict, finding dispositions and validation evidence. If the code changed after review, request [re-review](02-review.md) of the current changes.
3. Run `git diff --check` and `git diff --cached --check`. Inspect the actual changes for unintended edits, temporary debugging code, sensitive data and missing documentation. Do not display secrets.
4. Confirm applicable tests, type checks and required builds cover this version. Use [Testing](../../docs/developer/testing.md). Rerun permitted non-writing checks as needed. Report unavailable checks and distinguish previous evidence from fresh results.
5. Check each acceptance criterion and unresolved finding. Document any remaining risk and who accepted it.

## Return a decision

| Criterion | PASS / FAIL / UNVERIFIED | Evidence | Manual check remaining |
| --- | --- | --- | --- |
| AC1 | … | … | … |

Include files reviewed, exact commands and results, remaining risks, a suggested commit message and a draft Jira comment that reflects the actual status.

Choose one status before user testing.

- **READY FOR MANUAL QA** — review approved, required automated checks supported, only identified manual checks remain.
- **CHANGES REQUIRED** — confirmed defects or missing required implementation. Return to [Remediation](03-remediation.md).
- **BLOCKED** — required review or evidence is missing. State the precise blocker.

## Give the user a numbered manual checklist

For each check include a criterion ID, synthetic preconditions, exact actions, expected result and space for the observed outcome. Include a regression case. For UI changes cover affected desktop and mobile paths, short heights and keyboard use as applicable.

When the user reports results, record failures with reproduction steps for remediation. Mark the story **READY FOR USER COMMIT** only after all required checks pass and the user explicitly accepts the result. Leave commit and Jira actions to the user.
