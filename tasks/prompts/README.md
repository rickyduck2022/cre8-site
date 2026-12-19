# Jira stories in VS Code Chat

Open the cre8-site repository as the workspace. Use a chat mode with workspace tools. Keep tool approvals enabled. If the model cannot read a file, attach it with VS Code's Add Context control. A model without workspace tools can propose edits but cannot verify the working tree.

## Run a story

Read the [local pipeline guide](07-pipeline.md) for scope, safety, model settings, checkpoints and approval. Start from the repository root.

~~~powershell
.\scripts\qwen.ps1 doctor
.\scripts\qwen.ps1 run STORY-2.2-A -Preview
.\scripts\qwen.ps1 run STORY-2.2-A
~~~

The automated runner executes builds and tests inside a temporary Git worktree. Use trusted stories and code. Review the resulting patch and pending lessons before accepting either. Run proposal instead of run to generate a patch without executing it.

## VS Code Chat workflow

| Step | Suggested model | Chat | Instructions |
| --- | --- | --- | --- |
| Plan, implement and test | Qwen3.6 35B | Start here | [Development](01-development.md) |
| Review | Qwen3 Coder 30B | Fresh chat | [Independent review](02-review.md) |
| Fix and retest | Qwen3.6 35B | Original chat | [Remediation](03-remediation.md) |
| Re-review | Qwen3 Coder 30B | Fresh chat | [Independent review](02-review.md) |
| Verify and prepare manual QA | Qwen3.6 35B | Original chat | [Acceptance](04-acceptance.md) |
| Resume interrupted work | Current role's model | Either | [Continuation](05-continuation.md) |

Load only the file for the current step. Keep the original story and the latest handover together. A new chat cannot see the previous conversation automatically.

## Plan locally with Ollama

From the repository root, run these commands in PowerShell. The first prints the input without contacting Ollama. The second generates a plan.

```powershell
node scripts\qwen.mjs plan Media-upload-and-messenger --preview
node scripts\qwen.mjs plan Media-upload-and-messenger
```

Use any Markdown story name in `tasks`. The planner sends the story, agent rules, planning phases and short excerpts from linked, tracked UI, web and token sources to local Ollama. Check the preview for sensitive content and missing evidence. It defaults to `qwen3.6:35b-a3b`. Use `--model qwen3-coder:30b` to switch.

The reply streams to the terminal. Completed plans go to timestamped Markdown files in `tasks/plans`. The planner cannot edit source or run tests. Give the plan and original story to a workspace agent for implementation after review.

## Monitor Ollama

The shared monitor samples system CPU usage, CPU temperature and CPU fan RPM. Temperature and fan data require a running LibreHardwareMonitor or OpenHardwareMonitor with readable Windows WMI sensors. The monitor never changes fan settings. A missing or unrecognised sensor shows `N/A`. A measured zero remains visible. If your CPU fan has a generic label, verify its identifier in your hardware monitor and set `$env:QWEN_CPU_FAN_ID` to that identifier before starting the command.

New Qwen runs share up to 160 characters of the current response through a short-lived file in the user temp directory. The standalone monitor shows the most recent active preview. The file is removed on normal exit. After a forced stop a leftover file is ignored after 30 seconds. The output may include project code. No prompts or model reasoning fields are copied. Plain Ollama sessions and already running older scripts provide timings only.

`plan`, `revise` and each `implement` request automatically show elapsed time and new server timings in the same terminal. Reading progress includes cached input. The ETA estimates only the remaining input processing at the last logged speed. Plans and revisions switch to streaming text once the reply starts. Implementation shows output counts and speed instead of raw JSON. Completed requests report totals from the API.

Status goes to standard error and stays out of saved files. Logs are server-wide, so concurrent requests can affect the live figures. If timings are unavailable the script still runs and reports elapsed time.

Run this in another PowerShell window from the repository root.

```powershell
node scripts\qwen.mjs logs
```

Add `--once` for a single snapshot. Ctrl+C stops the monitor only. It checks the latest 1 MiB of the local Ollama server log every three seconds and prints changes. The input estimate excludes generation and is relative to the last recorded progress. Cached tokens count toward the percentage. The last HTTP result may belong to a previous request. Another client can become the latest task.

## Revise a saved plan

```powershell
node scripts\qwen.mjs revise Media-upload-and-messenger
```

This reloads the story, current excerpts and newest timestamped plan for that exact story. To supply notes for a specific draft, save them alongside it with the same filename ending in `.feedback.md` instead of `.md`. Without notes the terminal asks for feedback. Paste it and type `END` on its own line.

Use `--feedback "Include keyboard tests"` to override saved notes or `--preview` to inspect the request without running Ollama. A successful revision becomes the latest plan. Earlier drafts stay intact and their notes do not carry over automatically.

## Generate a patch after approving a plan

To include an exact JSX section in the initial implementation prompt, add a line like this to the story. Choose a unique literal fragment so the excerpt follows the code when line numbers change.

```markdown
<!-- qwen-source: packages/ui/src/templates/LatestDubsTemplate/LatestDubsTemplate.tsx {compactHeader ? ( -->
```

Use up to 12 markers for tracked source or documentation. Check them with `implement STORY --preview`. The model can request more context using a literal search, `@2:Button` for the second matching line, or `@lines 40-100` for a range of up to 100 lines. Planning and revision omit these implementation markers.

From the repository root, check the selected plan and initial instructions. Running the second command requests an implementation proposal from local Ollama.

```powershell
node scripts\qwen.mjs implement Media-upload-and-messenger --preview
node scripts\qwen.mjs implement Media-upload-and-messenger
```

The latest timestamped plan is used. Pass approval corrections with `--feedback "Preserve existing unread badge logic"`. The preview excludes subsequent model-requested excerpts. The model can request up to four rounds of text from existing tracked web, UI, token and documentation files. Use `--feedback` to narrow a large story to a single criterion. Each round may take several minutes. Watch progress with `node scripts\qwen.mjs logs` in another terminal.

1. Inspect both timestamped files under `tasks/implementations`. Check the patch against your story and existing work. The Markdown summary is generated by the model.
2. The script verifies exact replacements and runs `git apply --check`. It cannot create new source files or run generated commands. If you accept the diff, run the printed Git command from the repository root. Recheck if the working tree changed.
3. Run the relevant builds and tests from [the development workflow](01-development.md), then request [independent review](02-review.md). A clean patch check alone does not verify behaviour.

## Start in VS Code Chat

Copy this message and replace the bracketed text. If the story is already in the workspace, provide its exact path instead of pasting it.

```text
Follow AGENTS.md and tasks/prompts/01-development.md.
Plan only. Wait for APPROVE PLAN before editing.

Story ID and title: [ID and title]
User story: [who needs what and why]
Acceptance criteria:
- [observable outcome]
- [edge case or behaviour to preserve]
Scope exclusions and constraints: [if any]
```

When the plan is right, send `APPROVE PLAN` in the same chat. If it needs revision, describe the changes and request a revised plan.

## Move between chats

1. Copy the generated review handover into a fresh reviewer chat. Include the original acceptance criteria verbatim.
2. If the verdict is **REQUEST CHANGES**, paste the remediation handover into the original development chat. Repeat review after fixes. For **BLOCKED**, obtain the missing evidence first.
3. After approval, send the following message in the development chat.

```text
Follow AGENTS.md and tasks/prompts/04-acceptance.md for this story.
Here is the latest review verdict and any remaining comments:
[paste review]
```

4. Run the manual checklist. Send failures back through remediation and review. Commit only after you accept the result.

## Capture lessons after acceptance

If Ollama reports a length limit, the runner saves the incomplete response under `.cache/qwen/*.partial.txt` for local diagnosis. These ignored files can contain project code. Remove them when no longer needed. The runner retries only that request once with a larger budget unless the reported token count was already below the cap. In that case reduce the supplied context. Partial files are never used as plans, patches or lessons.

Run each stage separately from the repository root. Replace the example feedback with actual observations.

~~~powershell
pnpm.cmd run qwen:plan STORY-2.2-A
pnpm.cmd run qwen:revise STORY-2.2-A --feedback "Preserve title-only saves."
pnpm.cmd run qwen:implement STORY-2.2-A
pnpm.cmd run qwen:logs --once
pnpm.cmd run qwen:test
~~~

After applying, reviewing and testing changes, use [the lessons workflow](06-lessons.md). Preview shows the story, approved notes and up to 9,000 characters of tracked working changes against HEAD in linked web, UI and token sources. Check for unrelated edits. Use --feedback for actual results, committed changes or evidence outside that scope. Exclude sensitive data. The runner cannot see earlier chats or run your story tests.

~~~powershell
pnpm.cmd run qwen:learn STORY-2.2-A --preview
pnpm.cmd run qwen:learn STORY-2.2-A --feedback "Replace with verified changes and test results"
~~~

Review tasks/lessons/STORY-2.2-A.pending.md against source. Keep only verified single-line bullets, up to 500 characters each and 200 words total. Retain prior lessons that still apply. Approval replaces this story's approved file. Delete an unwanted pending file to discard it.

~~~powershell
pnpm.cmd run qwen:learn STORY-2.2-A --approve
~~~

Plan, revise and implement automatically reuse up to five related bullets from tasks/lessons/*.approved.md, ranked by shared paths, story family and vocabulary. Edit or remove outdated approved notes there. No model retraining occurs. PowerShell equivalents use .\scripts\qwen.ps1 learn STORY-2.2-A with -Preview, -Feedback or -Approve.

## Save a checkpoint

Before closing a long chat, send `Follow tasks/prompts/05-continuation.md in checkpoint mode.` Save the returned block with your story notes. Paste it into a new chat to resume. No prompt automatically changes Jira or commits files.
