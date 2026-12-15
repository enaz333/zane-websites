# Project authoring contract

`project.json` is the machine-readable source for the card, gallery and print cover. The same data drives all formats. Author content as plain UTF-8 JSON; relative assets use `assets/web/...` paths. Do not put base64 in the source manifest. Create `projects/<slug>/project.json` from this template. Set both `slug` and `route` and add the slug once to `site/site-config.json` in display order. For the default blocks layout, copy `blocks.json` to `projects/<slug>/content/blocks.json`. Start in draft. The build writes approved pages and prepared derivatives to `sites/personal/public/`. Keep all private material outside the source tree.

| Key | Meaning |
|---|---|
| slug | Stable lowercase hyphenated folder ID; don't change once published |
| route | Approved `/<slug>`; generated routing contract |
| status | draft / ready / archived; ready only with explicit owner approval |
| title | Actual project name, one line on mobile/print when feasible |
| description | One concise sentence; optional further context in editorial |
| palette.accent | Main color, six-digit hex |
| palette.textShade | Contrast color for desktop text field |
| palette.mobileBase | Clean mobile color; normally accent, not automatic muddy mix |
| palette.middle | Light tint for detail / PDF transition |
| gallery | Ordered objects: src, alt, caption, position; optional mobileSrc, fit |
| highlights | Keep up to eight `{title,text}` entries. An empty array is fine while hidden. Complete 3–8 entries before publishing with highlights on. |
| highlightsEnabled | Optional boolean, off by default. Set to `true` to show “What makes it cool?” on this card. |
| pdf | preserve include and coverImages while PDF development is paused |

Optional: titleLines (desktop-only preferred line breaks; should join to exact title), displayFont (CSS family, use local installed/licensed fonts), role, award, context, palette.start/end, links (descriptive related URL entries), legacyPaths (proposed redirect inputs, not automatically enacted), pdf.assetOverrides (map source path to print-only derivative), pdf.editorialOverride (true to use a custom `content/print-layout.html`). Context and relatedLinks are source fields; author them explicitly into editorial if they should be visible. Empty role or award fields are omitted, not rendered as blank labels. The right edge of “Full project details” aligns with the subtitle box when highlights are off. Drafts may be incomplete. Source notes must document provenance and credit. Only actual verified claims belong in published copy.

`content/editorial.html`: fragment containing one or more `.project-page.overview` sections with `.content` inner wrapper. Inline IDs and matching local hash links are namespaced by project; use double-quoted IDs/links. Built-in classes from Roses: opening-band, opening-copy, poster-card, editorial-grid, feature, feature-text, feature-media, media-pair, media-triptych, reflection, editorial-reflection. New project may use custom HTML plus `content/project.css` with all selectors scoped to `[data-project="<slug>"]`. Use project-local CSS, not another copy of shared component. For print-only CSS add `content/print.css` with scoped selectors. Use a separate page section for each print page. Assets in HTML use double-quoted local `src="assets/web/..."` paths. Video and novel embeds require deliberate support and static PDF fallbacks; current builder handles local src/href/poster assets, not arbitrary CSS url()/srcset transformations. Public links should be verified. Never add raw private source notes to editorial output.

Run `node scripts/build_portfolio.mjs` and `node scripts/check_portfolio.mjs`. Check both responsive layouts, card actions, inline expansion, optional metadata and the standalone route before requesting activation. Public project pages require ready status and visible placement. A hidden ready project retains its settings.

## Approved route and tuning

Route `/<slug>`; public output `<slug>/index.html`. PDF output is paused. Retain the manifest fields. `displayFont` defines project-specific local title family. Optional `cardTuning`:

```json
{"desktop":{"titleY":6,"subtitleY":-4,"roleY":0,"awardY":0},"mobile":{"titleGap":17,"subtitleGap":16,"metaGap":37,"actionsGap":30}}
```

Desktop additional offsets from V29 at 1440px, proportional to width. Mobile absolute CSS gaps. Omit fields for defaults. Limits in `lib/model.mjs (tuning)`. Do not reapply V18/V22 offsets.

## Hybrid editorial blocks

Select `editorialMode: "blocks"` and write `content/blocks.json` as an array of page groups, each with a `blocks` array. `text` (heading, paragraphs), `text-image` (heading, paragraphs, src, alt, caption), `image` (src, alt, caption), `image-pair` (images array), `reflection` (heading, paragraphs) supported. For custom composition omit mode or use `html` and write `content/editorial.html`. Each page group is one print page, continuous on web. Example:

```json
[{"blocks":[{"type":"text-image","heading":"The project","paragraphs":["Verified context."],"src":"assets/web/hero.jpg","alt":"Describe image","caption":"Context"},{"type":"reflection","heading":"Design insight","paragraphs":["What you learned."]}]}]
```

Project-local scoped `content/project.css`, optional `pdf.editorialOverride` and `content/print-layout.html` handle exceptions. Studio supports project controls and stable-key editorial adjustments.

## Flexible metadata
Optional `metadata` is the canonical ordered set of additional lines when present. Example: `[{"kind":"role","label":"Role","text":"Production Lead","bold":true},{"kind":"custom","label":"","text":"A collaboration with…","bold":false}]`. `kind` is `role`, `award` or `custom`; it controls spacing, not the display label. Maximum eight lines. Omit the array to preserve legacy `role`/`award` fallback. An empty array intentionally hides all lines. The same metadata renders in the card and print cover, so preserve the stored print settings. Do not copy old metadata back into a new array if the owner removed it.
