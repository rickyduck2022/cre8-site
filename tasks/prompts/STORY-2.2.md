# SCRUM-16 · Restrict & Isolate Empty Drafts

Run from the repository root. Use one command at a time. Inspect each saved plan before proceeding. Revise only when needed. Implement uses the latest saved plan for that task and proposes a patch for review. Skip implementation if coverage is complete.

## [A · Save validation](../STORY-2.2-A.md)

~~~powershell
.\scripts\qwen.ps1 plan STORY-2.2-A
.\scripts\qwen.ps1 revise STORY-2.2-A -Feedback "Preserve title-only first saves. Correct misleading file requirements and check invalid state recovery."
.\scripts\qwen.ps1 implement STORY-2.2-A -Feedback "Limit this patch to editor, service and focused UI tests. Flag server message parity for API follow-up."
~~~

## [B · Public visibility](../STORY-2.2-B.md)

~~~powershell
.\scripts\qwen.ps1 plan STORY-2.2-B
.\scripts\qwen.ps1 revise STORY-2.2-B -Feedback "Separate owner recovery from public queries. Include valid preset ZIP and legacy empty fixtures."
.\scripts\qwen.ps1 implement STORY-2.2-B -Feedback "Reuse isPublicPack. Cover missing query cases and fix only demonstrated leaks. Flag snapshot checks separately."
~~~

## [C · Sharing and docs](../STORY-2.2-C.md)

~~~powershell
.\scripts\qwen.ps1 plan STORY-2.2-C
.\scripts\qwen.ps1 revise STORY-2.2-C -Feedback "Check disabled Share, stale dialog selection and Messenger eligibility. Preserve valid sharing."
.\scripts\qwen.ps1 implement STORY-2.2-C -Feedback "Use existing eligibility helpers. Only change verified gaps. Keep documentation consistent with actual behaviour."
~~~

## Monitor in a separate PowerShell window

~~~powershell
.\scripts\qwen.ps1 logs
~~~

Append -Preview to inspect a prompt without starting inference. Revise and implement require a saved plan. If script execution is restricted, use node scripts\qwen.mjs with the same verb and task, replacing -Feedback and -Preview with --feedback and --preview.

## Workspace follow-up

The runner excludes API sources. Use the following prompts in a workspace chat for server checks, review and acceptance. Attach the proposed patch if it has not been applied.

## API follow-up · if local Qwen handled the UI

~~~text
Follow AGENTS.md. Check only the API requirements in tasks/STORY-2.2-{A,B,C}.md. Inspect apps/api/src/server.mjs and apps/api/test/packs.test.mjs for empty saves, public snapshots and direct sharing. Use isolated synthetic tests. Preserve title-only drafts and private owner recovery. Plan only. Await approval.
~~~

## Independent review · fresh chat

~~~text
Follow AGENTS.md and tasks/prompts/02-review.md. Review the actual SCRUM-16 changes against tasks/STORY-2.2-{A,B,C}.md. Inspect new files too. Ignore unrelated edits. Check title-only saves, legacy data, audience rules, stale share actions and tests that could pass without the fix. Cite file and line for each finding. No edits.
~~~

## Fix · original chat

~~~text
Follow tasks/prompts/03-remediation.md. Verify the pasted findings against source. Fix confirmed issues only, rerun affected tests and report remaining gaps. Findings follow.
~~~

## Acceptance · after re-review

~~~text
Follow tasks/prompts/04-acceptance.md. Check tasks/STORY-2.2-{A,B,C}.md against the final diff and actual test results. Return a Jira checklist with pass, fail or unverified and evidence per criterion. Include manual checks for owner and visitor. Do not post or commit.
~~~

