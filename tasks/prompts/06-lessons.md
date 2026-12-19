# 06 · Capture reusable lessons

Review the completed story and extract lessons that would help another Qwen session work on this repository. Follow [AGENTS.md](../../AGENTS.md). Return proposed notes for human review. Do not edit files.

## Check the evidence

Use the story, final changes, review findings and observed test results. Check only the relevant source sections and existing project notes available to you. If you lack evidence, ask for the smallest missing excerpt. Never treat a reviewer's suggestion as a verified fact on its own.

## Write the notes

- For each incorrect assumption, explain what corrected it and how to avoid repeating it.
- Capture reusable coding patterns, architectural decisions and testing conventions. Include when each applies.
- Cite a stable file path and symbol or test name where possible.
- Omit duplicates, temporary implementation details, speculation, secrets and personal data.

Return **at most 200 words of Markdown**. Use one bullet per lesson and include only relevant headings. If nothing new is verified, reply `No new verified lessons.`

```markdown
## Lessons from [story ID]

### Mistakes to avoid
- [Mistaken assumption] → [verified correction and future check].

### Architecture and coding patterns
- [When this applies] → [pattern to reuse and source].

### Testing conventions
- [Behaviour to verify] → [test setup and assertion that catch regressions].
```
