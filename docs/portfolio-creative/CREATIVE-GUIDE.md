# Portfolio creative intelligence

Living, portfolio-only guidance. The owner approved agent-maintained learning from ordinary creative collaboration and published Studio refinements. The owner does not need to maintain these files or approve individual non-sensitive lessons. This is not a template library, a model training pipeline, or permission to publish/deploy code.

## Creative direction

- Each project should have its own identity, rooted in the subject, its actual story and materials. Carry forward the reasoning, not the layout. Shared website components and accessibility contracts remain intact unless explicitly changed.
- Make the work and its interesting ideas lead. The presentation should help a reader understand and experience the subject, not advertise the designer or show off the interface.
- Learn both the large creative decisions made with agents and the small deliberate adjustments made by the owner in Studio. Repeated subtle corrections matter.
- Explicit current owner direction wins over prior learned preferences. Distinguish confirmed directions, emerging observations, and local decisions. No unverified interpretation is a hard rule.
- See [COPY.md](COPY.md), [DESIGN.md](DESIGN.md), and [STORYTELLING.md](STORYTELLING.md). Read the existing [writing guide](../../sites/personal/src/portfolio/editorial/WRITING-GUIDE.md), [layout guide](../../sites/personal/src/portfolio/editorial/LAYOUT-GUIDE.md), [technical preferences](../../sites/personal/src/portfolio/editorial/PREFERENCES.md) and design-system contracts as applicable. Do not silently revise those contracts.

## Agent learning protocol (required)

### At the start of a portfolio creative task

1. Retrieve fresh `main` from enaz333/zane-websites, pin its SHA, and read the four living guides and [learning-state.json](learning-state.json). This applies to ChatGPT and Codex alike, including conceptual creative work in a GitHub-connected session. Use the connector/file API when no local Git checkout is available; do not assume old chat context is current.
2. Review the unprocessed canonical revisions before drafting. Use first-parent history from `reviewed_main_sha` through the pinned main SHA, oldest first (locally: `git log --first-parent --reverse <bookmark>..<pinned-main>`, then `git diff <commit>^1 <commit> -- <relevant-paths>`). With the connector, walk each commit's first parent back to the bookmark using the GitHub commit API; fetch individual parent/commit file contents or PR patches. Paginate as needed. Compare actual old and new values, not just change counts, and do not count the PR branch and its merge twice. Never use only a net diff across the whole range: successive small Studio changes may otherwise disappear.
3. Focus on canonical project manifests, editorial HTML/blocks/CSS, homepage opening and site configuration, and meaningful shared rendering/design changes under `sites/personal/src/portfolio/`. Ignore generated output, binaries, media hashes, build changes, unrelated sites and learning-doc-only commits. Existing Studio PRs are recognizable by their validated Studio content publishing commits and PR provenance; verify the actual changed fields. Merged main is the review boundary, not proof that a release succeeded; check release status when calling something live, and don't elevate failed/reverted work into a preferred example. Unpublished private saves are out of scope.
4. For Studio edits, compare old/new text, field-level desktop/mobile offsets, image order/crops, visibility, captions and other meaningful decisions. Review even small changes. Note uncertainty about intent; a typo, new fact, bug fix, transient experiment or layout constraint is not a general style preference. For agent-created changes, require owner feedback or evidence of acceptance; do not learn from your own output as if it were the owner's taste.
5. Incorporate supported lessons into the relevant guide in the working context before generating new work. The state is a bookmark, not an analytics system. If history is incomplete, the bookmark is not an ancestor, or a diff is truncated, do not advance past the gap; retrieve missing evidence or disclose the gap and leave it for the next agent. On docs-only/unrelated history, no standalone bookmark-only PR is needed; it can advance with the next substantive guide update.

### While iterating

- Keep track of significant owner instructions, reasons, corrections and decisions in the current working context. Where available, retain references to the starting source revision and final version. If a first draft was never committed, use the actual draft in your context; never reconstruct a fictional before/after or assert the author from a diff alone.
- Use the freshest guide and the current request to inform the next version. Do not interrupt the owner to classify or approve lessons. Don't create an additional Studio UI, keystroke logger, automation, AI service or database.
- Store only distilled non-sensitive portfolio preferences and short examples already public or explicitly cleared for public Git. Never commit private conversations, unapproved copy, raw notes, personal data, private assets or credentials, including in PRs or commit messages.

### When finalizing

- As part of a normal agent-led edit, incorporate meaningful feedback into these documents before finalizing the changes/PR. Refine, consolidate or replace existing guidance instead of continually appending. State scope and exceptions, link concise evidence (project, field and commit/PR). Clearly mark observations as tentative when intent is unknown. If nothing meaningful was learned, don't invent a lesson.
- Advance `reviewed_main_sha` only to the last contiguous reviewed first-parent main commit, never to your unmerged branch. Commit the updated guides and state together. If a task ends without a source change, a focused docs-only PR is appropriate for durable, non-sensitive lessons. Don't mark an unmerged or unwritten lesson as persisted. If write access is unavailable, report the limitation; don't pretend the shared guide was updated.
- Before writing, re-fetch main and current guide versions; reconcile concurrent updates rather than overwriting them. Never force-push or regress a cursor. Use an ordinary focused branch/PR and existing required CI; merge only through the existing protections. Guide changes do not require a website deployment. Existing source publishing approvals still apply. If a guide update cannot merge, leave it in the PR and let the next agent review the unprocessed revisions; deduplicate by evidence references.
- Keep these four guides concise (aim for a few hundred words per topic, consolidate when they grow; this protocol is exempt). Keep a small number of representative examples. Prefer a principle and its exception over an ever-growing list of rules. The history is the evidence archive.
- In the ordinary completion report, briefly say what new lessons were saved (or why none were). Do not ask the owner to manage learning.

Studio records; the next active agent learns; GitHub remembers. Studio-only publications are interpreted before the next creative task, not by a background model at publish time.
