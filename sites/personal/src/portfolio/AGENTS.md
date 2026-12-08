# Portfolio source

Read the root `PORTFOLIO-WORKFLOW.md`, `sites/personal/AGENTS.md`, `design-system/DESIGN-SYSTEM.md`, `design-system/tokens.json`, and the applicable editorial guidance before a design/content change. The supplied V29 card and V7 opening are the visual contracts. Preserve project-local conventions and approved tuning.

Canonical content is `projects/<slug>/project.json` plus its `content/` and prepared `assets/web/`. Opening content is `site/homepage/opening.json`; `site/site-config.json` is the sole project ordering source. Never edit generated public HTML. `lib/render.mjs` is the single production/Studio/download/PDF renderer; do not introduce a second templating system. The original Python generators were replaced by this shared cloud-compatible port; their Mac-only commands do not apply here.

Default to a focused project-local edit. Keep desktop and mobile tuning independent. Print/PDF development is paused; preserve existing exceptions without working on them. Preserve shared geometry, animations, metadata semantics, What’s cool, galleries, captions, multi-shelf expansion and independent project pages. Explicitly empty metadata stays empty. Do not invent project facts or publish drafts automatically. Give a new project an unreserved memorable personal path; it starts as `draft` until owner-approved activation.

Private notes, original media, raw CSV/JSON, local history and unapproved PDF exports never enter public Git or assets. Use the private cloud draft/upload workflow for owner material. `media.json` may reference only schema-allowlisted web derivative namespaces. Never expose R2 drafts, originals, recovery or PDF namespaces.

For Cicadas keep the existing `<cicada-tree-map>` mount, actual component, 24 Chicago records, corrected `inner.highs.fields` coordinate, attribution and immutable 37,455,625-byte archive. Do not rebuild imagery or alter map behavior during ordinary page art direction. Preserve print exclusion and the explicit local-file fallback.

Run `node scripts/build_portfolio.mjs` and `node scripts/check_portfolio.mjs` from the repository root, plus root checks relevant to the change. Inspect actual desktop/mobile pages. Do not generate PDF proofs, inspect PDF pages or block a website edit on an unrelated print issue. The source folder contains no paid font binaries; do not silently introduce font substitutions or a new design. Report actual browser/live checks without claiming Safari or owner authentication unless tested.

Studio uses the same model/renderer for Projects, dedicated Photography controls, Opening and HTML/ZIP previews. Publish prepares its private snapshot internally; ordinary editing stays in the browser. Preserve PDF fields during website edits even while `lib/features.mjs` sets `PDF_ENABLED = false`. Re-enabling PDF requires an explicitly requested engineering change and its focused PDF checks.

At the start of substantive portfolio work, check outstanding visual review records using the procedure in PORTFOLIO-WORKFLOW.md. Review the affected section at relevant viewport widths and preserve intentional visual relationships.

## Shared project chapters

Keep introductory material before the chapter group. In custom editorial HTML, mark adjacent sibling disclosures with stable IDs, e.g. `<details data-chapter-id="process"><summary>Process</summary>…</details>`. The first child is the summary, followed by the complete project-local body. Keep nested transcripts and other local disclosures unmarked. Preserve stable Studio keys on body content when moving it. An authored `open` attribute sets the initial state.

In project.json, list those IDs plus the reserved `gallery` in `chapters`, in display order. Each entry has `id`, `title`, optional `subtitle` and `showSubtitle`. Set `visible: false` to hide a story chapter. The gallery uses the existing `photography.galleryEnabled` flag and photo library. A project with no authored chapters gets an implicit gallery. Studio edits the manifest and the shared renderer supplies the header and visible numbering. Keep the source summary as the print fallback. Use `hidden: true` on a ready project to retain its settings and remove its public card and page.
