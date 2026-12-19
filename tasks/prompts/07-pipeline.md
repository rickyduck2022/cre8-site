# Local Qwen story pipeline

Run from the repository root with PowerShell. Start with the story filename without its extension. The PowerShell wrapper also works when pnpm cannot start the package scripts.

~~~powershell
.\scripts\qwen.ps1 doctor
.\scripts\qwen.ps1 run STORY-2.2-A -Preview
.\scripts\qwen.ps1 run STORY-2.2-A
~~~

In a second window, use the live monitor or request one snapshot.

~~~powershell
node scripts\qwen.mjs logs --stream
node scripts\qwen.mjs logs --raw
.\scripts\qwen.ps1 logs
.\scripts\qwen.ps1 status STORY-2.2-A
~~~

Choose one command per monitor. Use --stream for a fixed dashboard above the rolling response with syntax highlighting for fenced code and JSON. The equivalent package command is pnpm.cmd run qwen:stream. Use a colour-capable terminal. NO_COLOR disables highlighting. Redirected output and dumb terminals receive text only. Use --raw for continuous unformatted response text with blank lines between requests. Ctrl+C closes the monitor independently.

Start the monitor before or during a request made by the updated runner. A late subscriber receives the current answer so far at the next update. Earlier runner versions and unrelated Ollama clients cannot supply this stream. Each listener uses a temporary file under .cache/qwen/listeners, removed on normal exit. A hard termination can leave that file behind. Keep it private because responses may contain source code.

The task percentage counts completed tasks in the queue. Input progress comes from available Ollama timings. The output percentage measures use of the token budget. A response can finish at any percentage. Before decomposition the total is unknown.

### Dashboard controls

The interactive stream decodes Qwen JSON into task lists, source requests, proposed edits with highlighted Before and After sections, and review verdicts. A streaming preview may still change. Only completed responses enter the runner's validation steps. Unrecognised JSON remains visible, and --raw preserves the original response format.

The header stays fixed while the highlighted response scrolls. The task bar tracks the queue. The second bar shows prompt processing when available, then output budget usage. Hardware readings stay in the footer. On short terminals the dashboard automatically prioritises the response.

| Key | Action |
| --- | --- |
| C | Switch between compact and full layouts |
| Space | Freeze the response or follow new output again |
| Up / Down | Scroll by line |
| Page Up / Page Down | Scroll by page |
| End | Return to the latest output |
| Q or Ctrl+C | Close the monitor without stopping the runner |

Pausing the view leaves the runner and statistics active. Resizing returns to the latest output. If the dashboard is already open when you update the scripts, restart only the monitor.

The banner uses the Markdown title and the first “As a…” paragraph, falling back to the first descriptive paragraph. It appears before inference and in status, the monitor and the saved summary. The first ETA needs one completed task. Streaming token counts approximate chunk counts. Completed request timings come from Ollama. CPU package temperature and designated CPU fan RPM require a supported Windows sensor provider. Missing sensors display N/A.

## Story requirements

- Create one Markdown file directly in tasks. Give each acceptance criterion a stable ID such as AC1. Numbered criteria without IDs can use short descriptions.
- Link existing files using paths relative to tasks. Link at least one focused test under packages/ui/src for code tasks. See [an example](../STORY-2.2-A.md).
- Optional source anchors use HTML comments such as the example below. Anchors must exist in tracked files.
- Automated edits are limited to existing linked web, UI, token and docs sources. The model can request further excerpts within each task. API, databases, new files, deletion, dependency changes and live browser checks remain separate work.

~~~markdown
<!-- qwen-source: apps/web/src/services/packs.ts export function packDraftSaveError -->
~~~

## Commands

| Root package command | Purpose |
| --- | --- |
| pnpm.cmd run qwen:doctor | Inspect Node, pnpm, Git, required files and installed local models |
| pnpm.cmd run qwen:benchmark | Measure initial and warm requests sequentially, saving tasks/runs/benchmark.json |
| pnpm.cmd run qwen:preflight STORY-4.3 | Check story links, model availability, build and focused tests without generating a response |
| pnpm.cmd run qwen:split STORY-2.2-A | Save a plan and validated task queue without applying patches |
| pnpm.cmd run qwen:run STORY-2.2-A | Execute the queue through isolated verification and pending lessons |
| pnpm.cmd run qwen:resume STORY-2.2-A | Rebuild isolation and replay unchanged checkpoints |
| pnpm.cmd run qwen:status STORY-2.2-A | Read the latest checkpoint for this story |
| pnpm.cmd run qwen:logs --once | Show current story, server status, sensors and recent output |
| pnpm.cmd run qwen:review STORY-2.2-A | Review saved candidates with fresh reviewer calls |
| pnpm.cmd run qwen:fix STORY-2.2-A | Recheck findings and attempt bounded corrections |
| pnpm.cmd run qwen:verify STORY-2.2-A | Replay cached proposals and rerun checks without new inference |
| pnpm.cmd run qwen:proposal STORY-2.2-A | Use the previous patch-only planning and review workflow |
| pnpm.cmd run qwen:test | Test the runner with synthetic repositories and model responses |

The standalone plan, revise, implement and learn commands remain available. The standalone plan files and automated queues are separate. For a planning-only laptop without the pinned package manager, use split or proposal. For the previous latest-plan behaviour use proposal with -Resume.

Use -Model, -Coder and -Reviewer for local model names in PowerShell. The package equivalents are --model, --coder and --reviewer. Use the same overrides when resuming. Only change feedback to start a distinct candidate series. Configuration lives in [qwen-config.json](../../scripts/qwen-config.json). All calls run sequentially.

## Verification boundary

Review the story and trust the linked code before running. A Git worktree isolates file changes. It is not an operating-system sandbox. Builds and generated tests run with your account's permissions. Use proposal when execution is inappropriate.

Use Node 22 and pnpm 9.15.4. The isolated worktree needs an existing offline pnpm cache. Dependency preparation runs offline with a frozen lockfile and install scripts disabled. The runner never links the original node_modules. Verification uses fixed commands, ordered builds of tokens, UI, web and admin for shared changes, then focused Vitest files and Git whitespace checks. Web-only changes build web first. Docs-only tasks use the Git check. No model-supplied shell commands are executed.

The disposable checkout starts at HEAD plus tracked edits to files linked by the story. Other local changes stay outside the checkout. Untracked files are counted and excluded. A missing or untracked linked file blocks the run. When Git cannot write worktree metadata, the runner uses a temporary repository that reads the existing Git objects. Only an explicit apply command can change the original source.

Run `node scripts\qwen.mjs preflight STORY-4.3` if PowerShell blocks scripts. This saves a separate preflight/baseline.json and preserves any existing checkpoint. The pipeline also checks the starting build and tests before planning. A failing baseline stops generation. Fix the environment or existing failure first. Resume reuses passing baseline evidence for unchanged inputs. Verify forces fresh checks.

QWEN_IDLE_TIMEOUT_MS sets the Ollama inactivity limit (default 1800000 ms). Streaming activity resets the timer. QWEN_CHECK_TIMEOUT_MS sets the limit per pnpm command (default 600000 ms). Both accept positive whole milliseconds.

## Checkpoints and failures

Open the directory printed by status. Each input version has its own folder in tasks/runs. Task proposals and reviews can be reused across run versions when the request, task, scoped file contents and model settings match. Checks still run against the new baseline. A repeated read triggers an edits-only request. Oversized multi-file proposals can retry one file at a time before combined validation.

A blocked task rolls back in the isolated checkout. Later tasks that depend on the blocked task or use its files are deferred. Independent tasks may finish. Status lists blocked and deferred task IDs. Any unresolved failure prevents approval. Resume after addressing the reported issue. Apply requires the exact patch from a successful review run. Baseline changes, story changes, rules, approved lessons, configuration and feedback can select a different version. Keep the same inputs when recovering an interrupted task.

- state.json, context.json, plan.md and manifest.json describe execution.
- T01 and subsequent folders contain the candidate patch, per-attempt checks, review and completion state.
- history.jsonl records request metrics and failure categories. Incomplete output stays under .cache/qwen and is never applied.
- integration.json records cumulative verification. final.patch contains only the combined changes against the starting source. Read summary.md and confirm status is awaiting human review before applying anything.
- lessons.pending.md contains proposals. Review before approving. If a pending or approved note exists for the same story, merge any new evidence manually to preserve prior knowledge.

The runner retries malformed responses, connection failures, repetition and truncation within finite limits. It narrows optional context, rejects oversized required evidence and stops for missing source, permission failures or unresolved findings. A blocked run may have earlier patch artifacts. Use status to check the latest decision. No automatic human approval is implied.

## Optional live smoke test

The regular suite uses synthetic model responses and stubbed dependency and build commands. To exercise local models and Git without changing the site, run the opt-in test below. It uses a disposable repository and a one-line documentation correction. Allow several minutes on CPU.

~~~powershell
$env:QWEN_LIVE_TEST = '1'
try {
    node --test --test-name-pattern='live Ollama' scripts\qwen-pipeline.test.mjs
} finally {
    Remove-Item Env:\QWEN_LIVE_TEST
}
~~~

Approved notes can also be filed under architecture, frontend, testing, api, performance or failures inside tasks/lessons. Only files ending in .approved.md participate in retrieval. Run statistics and pending text never become project instructions automatically.

