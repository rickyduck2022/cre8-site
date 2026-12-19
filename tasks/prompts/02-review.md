# 02 · Independent code review

Act as a reviewer in a fresh chat. Follow [AGENTS.md](../../AGENTS.md). Review only. Do not edit files, install dependencies, run builds that write artifacts, start servers, commit or update Jira.

## Establish scope

1. Run `git status --short` first. Name the files you plan to inspect. Obtain the original story, acceptance criteria, approved scope and pre-existing change list.
2. Use `git diff --stat HEAD` and inspect `git diff HEAD -- <story-paths>` with actual paths. Check staged and unstaged changes separately if needed. Inspect relevant untracked files explicitly. Exclude unrelated changes even within shared files.
3. For a re-review, verify each previous finding against the current code and inspect the entire story for new regressions. If changes are committed, use the supplied base revision. Never guess a missing baseline.
4. Read relevant [specialist contracts](../../docs/developer/README.md) and surrounding source. Use the implementation report as a lead. Independently establish what the code does.

## Verify

- Trace each criterion through real entry points and state owners. Check success, failure, navigation and boundary cases relevant to the story.
- Inspect type safety, asynchronous updates, data access, accessibility and compatibility where affected.
- Check whether tests would fail if the fix disappeared. Flag empty initial state, copied production logic, excessive mocking or assertions that cannot catch the defect.
- Run permitted focused checks that leave the workspace unchanged. Distinguish observed results from reported results. Explain missing evidence and avoid speculative findings.

## Return findings first

For each issue give a stable ID, severity, file and line, trigger, evidence, user impact, smallest correction and regression test. Keep IDs stable across review rounds. Explain any disputed finding with source evidence.

| Severity | Meaning |
| --- | --- |
| Critical | Data loss, unauthorized access or severe failure |
| High | Broken acceptance criterion or major regression |
| Medium | Reproducible edge case or material maintenance risk |
| Low | Small, non-blocking improvement |

Then provide an AC-by-AC PASS, FAIL or UNVERIFIED table, commands run, test gaps and one verdict.

- **APPROVE** — requirements supported and no unresolved issues.
- **APPROVE WITH NON-BLOCKING COMMENTS** — only optional improvements remain.
- **REQUEST CHANGES** — confirmed defects or required coverage gaps remain.
- **BLOCKED — INSUFFICIENT EVIDENCE** — missing scope, source or validation prevents a reliable decision. Specify the missing evidence.

For requested changes, finish with one copyable message.

```text
Follow AGENTS.md and tasks/prompts/03-remediation.md.
Story and original acceptance criteria:
Approved scope and unrelated changes to preserve:
Review findings by ID, evidence, location and impact:
Checks run, results and remaining gaps:
```

After approval, pass the verdict and evidence to [Acceptance](04-acceptance.md).
