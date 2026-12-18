I've written AGENTS.md from all eight handbook docs. Put it in the repo root.

Before relying on it, check these:

Doc paths in section 10. I derived docs/packs.md, docs/features/... and the others from the relative links in your handbook. Correct any that differ in the real tree.
Filename. Check Hermes's "Context Files" docs page to confirm it loads AGENTS.md. If it expects a different name, rename the file.
Package names. I took @craft/api and the others from the commands in your docs. A quick look at the package.json files will confirm them.

The file is roughly 3,000 tokens, which Hermes will include in every prompt. That's affordable with your 64K context, but each token adds prompt-processing time on your CPU. If first-turn speed becomes painful, delete sections 8, 11 and 12, which matter least for everyday coding tasks. Keep sections 2, 3, 4 and 6.

It deliberately includes a few rules aimed at a smaller local model:

Plan first: propose a plan before large edits and ask when scope is unclear.
Hard stops: destructive commands are forbidden outright, not just discouraged.
Reporting: it must say what it ran and what it couldn't verify.

After a week of use, note which rules it ignores. Those are the ones to shorten or rephrase.