# 05 · Save or resume a story

Use this when context is running low, switching models or recovering an interrupted chat. Follow [AGENTS.md](../../AGENTS.md). Run `git status --short` first and name the files to inspect. Do not change files while creating or reconstructing a checkpoint.

## Checkpoint mode

Compare the current working tree with the story baseline. Summarise verified progress in one copyable block. Save space by citing paths and symbols instead of pasting source. Omit secrets, credentials, private data and raw logs containing sensitive values.

```text
Follow AGENTS.md and tasks/prompts/05-continuation.md in resume mode.
Story ID and original criteria with stable IDs:
Role and phase:
Approved plan, approval evidence or approval pending:
Applicable prompt file and specialist documents:
Branch and baseline revision, if known:
Pre-existing edits and overlapping hunks to preserve:
Files changed for this story, including untracked files:
Completed steps and decisions:
Commands run, observed outcomes and checks still needed:
Open findings, review verdict and manual QA status:
Blockers or unresolved questions:
Next concrete action and stop condition:
```

Return this block to the user. Do not assume another chat can access it.

## Resume mode

1. Compare the checkpoint with `git status --short`, `git diff --stat HEAD` and relevant files. Account for intervening changes. Never overwrite unfamiliar edits.
2. If the chat closed before a checkpoint was made, reconstruct only what source, Git and the user-provided story establish. Treat missing approvals, test outcomes and verdicts as unknown.
3. Restore the correct role using [Development](01-development.md), [Review](02-review.md), [Remediation](03-remediation.md) or [Acceptance](04-acceptance.md). Preserve read-only restrictions.
4. State what is complete, what changed and the next action. Continue from the first unverified step within the approved scope. If approval cannot be established, present the reconstructed plan and wait for the user before editing.
