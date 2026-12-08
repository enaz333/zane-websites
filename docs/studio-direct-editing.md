# Portfolio Studio direct editing

Engineering upgrade on `codex/studio-direct-editing`, based on main `a89ef34693e4f375ca9daf6aad2dc8979405de1e`. No production activation or deployment is authorized by this implementation PR. Existing production review remains required.

## Editing

Viewport and interaction mode are independent. Preview operates the website normally. Edit opens the existing text editor or project photo library. Use a chapter's empty toggle area, or Alt-click, to operate navigation while editing. Align selects content for horizontal spacing, vertical spacing and scale; controls are independent per device. Dragging and sliders give local feedback and reconcile through the shared renderer when finished. Reset clears the selected device's alignment. Custom guides are normalized to the viewport, drag to move, double-click to remove, and remain session-only. Swatches edit their own project without changing the selected project.

## Source contract for future projects

Keep each custom story in its project's `content/editorial.html`. Add a unique, persistent `data-studio-key="v-meaningful-name"` to editable text containers, ordinary photographs and supported logical groups. Existing IDs are explicit source annotations, not dynamically generated DOM positions. Keep IDs when rearranging a story; never renumber existing elements. Repeated copy uses distinct IDs. Exclude specialized components, map internals, video, scripts and SVG artwork.

`lib/visual.mjs` inventories canonical source ranges. A text slot is scoped to its owning key and pinned source segment. Links and other structural markup remain immutable; text before, inside and after links has separate editable slots. Existing bold/italic/line breaks use the established escaped inline format. Source changes invalidate affected old overrides instead of silently editing another passage. Add canonical IDs through an engineering PR; Studio never supplies raw HTML or CSS.

Optional project fields:

- `editorialEdits.<key>` holds a verified source `base`, escaped `text`, approved `image` metadata, or bounded device `layout`.
- `photoPlacements.card:<library-src>` and `grid:<library-src>` replace a single placement, retaining the library and other occurrences. Replacement metadata comes from the new photo, with editable alt text/caption. Old responsive sources and dimensions do not leak into an editorial replacement.
- `elementLayout` stores bounded card/group or gallery placement adjustments. Existing card and opening tuning fields continue to own equivalent controls.

All fields pass the existing merge/validation, dirty comparison, private snapshot, recovery/reconciliation, changed-file generation, shared rendering, download and trusted automatic eligibility paths. Automatic eligibility still allows JSON only; source HTML, CSS, scripts, IDs and engineering changes require review. No infrastructure/authentication changes were made.

## Verification and resuming

Focused regressions: `node --test tests/portfolio-visual-editing.test.mjs`. Full repository commands remain in README. Optional real Chrome checks use an already installed Playwright module and Chrome, without adding dependencies:

```sh
PORTFOLIO_BROWSER_MODULE=/absolute/path/to/playwright/index.mjs \
PORTFOLIO_CHROME='/Applications/Google Chrome.app/Contents/MacOS/Google Chrome' \
node tests/portfolio-visual-browser.mjs
```

The browser check starts a loopback fixture with synthetic in-memory drafts and never clicks Publish. Do not use production drafts for test data. Acceptance passed in local Chrome: Cicada headings/paragraphs/captions/labels, photograph replacement/cancellation and caption editing, scaled iframe dragging, numeric alignment/reset/device isolation, modes/custom guides, swatches, private Save/reload/recovery, Photography navigation/replacement, Roses and Arrrduino stories, and opening scroll/focus. The full Node suite passed (102 passed, 2 existing skips), all 96 Python tests passed, source checks passed (611), portfolio checks passed (458), and the private Studio release dry-run passed. These are isolated local checks, not production authentication or deployment verification. The Cicada map archive is not bundled into the fixture; full live map imagery/range-backed acceptance still requires the existing protected release check. PDF work remains paused.

Deferred: multi-selection, snapping and extra universal gradient controls. Future block-based stories should continue using structured block fields; the new canonical-HTML registry does not turn them into generic blocks.
