# Portfolio Studio direct editing

Initial upgrade: [PR #78](https://github.com/enaz333/zane-websites/pull/78). View stability and multi-selection follow-up: `codex/studio-selection-stability`, based on main `fb4cf83c5900aa4f74382608a63780f0c236c80d`. No production activation or deployment is authorized by this implementation PR. Existing production review remains required.

## Editing

Viewport and interaction mode are independent. Preview operates the website normally. Edit opens the existing text editor or project photo library. Use a chapter's empty toggle area, or Alt-click, to operate navigation while editing. Align selects content for horizontal spacing, vertical spacing and scale; controls are independent per device. Shift-click adds or removes elements from a multi-selection; dragging or numeric controls move/scale the selection together while retaining relative offsets. Selecting a parent replaces its selected descendants to prevent duplicate movement. A metadata label and its text move through their shared line once. Clear selection removes only the Studio selection. Dragging and directional controls give local feedback and reconcile through the shared renderer when finished. Reset clears the selected device’s new visual refinement. Custom guides are normalized to the viewport, drag to move, double-click to remove, and remain session-only. Swatches edit their own project without changing the selected project.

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

Deferred: snapping and extra universal gradient controls. Future block-based stories should continue using structured block fields; the new canonical-HTML registry does not turn them into generic blocks.

## View stability follow-up

The regression reproduced the pre-fix selected-project preview jumping from an internal scroll position of 970 to 0 after an alignment update. Restoring scroll while the shelf was still running its expansion animation allowed that position to be clamped to the collapsed document.

Studio now restores native chapters and direct shelf state before scroll, suppresses replayed expansion animations during reconciliation, and uses a stable element anchor plus bounded layout observation for late media. Fresh user input cancels that observation. Restoration never clicks navigation links, moves focus into the iframe, or recreates a focused alignment field. The alignment toolbar keeps a stable height while selecting. Selection and guides remain session-only; multi-selection writes existing per-element or metadata-line layout fields.

`tests/portfolio-studio-view-browser.mjs` covers deep selected-project and All-project Edit/Align updates, the Note label/text group, dragging/scaling/toggling, independent devices, reset and private fixture Save/reload. It can use `PORTFOLIO_STUDIO_BASELINE_HTML` with the old public Studio source to demonstrate the regression. `tests/portfolio-studio-selection.test.mjs` protects relative group movement and parent/child deduplication.

Follow-up validation: both real Chrome scripts passed without JavaScript errors, including the new selected/All-project view assertions and the original direct-editing acceptance run. The pre-fix HTML fails the selected-project view assertion. Node: 105 passed and 2 existing skips; Python: all 96 passed; portfolio/source/registry/path checks and the private release dry-run passed. No production Publish or deployment was performed.

## Preventing the transient refresh flash

The eventual-scroll assertions above did not catch an intermediate paint of the first project before restoration completed. The browser regression now samples every parent-window animation frame throughout All-project Edit and Align updates. It reproduces the intermediate scroll-to-zero frames in PR #79, despite that version eventually returning to the correct view.

Studio keeps the current iframe visible and interactive while one hidden replacement uses the same server-rendered HTML. At readiness, it captures the latest viewport/interaction state, restores and binds the replacement, then swaps it into view within one task. The visible iframe is never cleared or navigated during refresh. Stale or timed-out replacements are discarded while the current preview and working model remain available. The opening's existing lightweight update path stays intact. No new saved fields, publishing permissions or renderer were added.

The browser test also delays replacement preparation and makes a newer edit from the still-visible frame, checking that the stale frame cannot replace it. Original direct-editing and multi-selection acceptance checks remain required.

## Precision alignment and session history

Studio opens on All projects. The scope stays selected when a sidebar project changes. In Align, click visible text, a photograph, or a registered logo. For an editorial logo or wordmark with its own display box, give the wrapper a stable `data-studio-key` and `data-studio-align="group"`. A separately keyed parent list item makes its full row available through Select group. The alignment controls sit to the right on desktop and beside the project settings below the preview on narrow screens. Shift-click adds another target. Move with the arrows at 1, 5 or 10 CSS pixels, drag, or enter an offset. Mixed values use the arrows to preserve spacing. Select group moves the selection to its containing figure or content group. Scale buttons preserve size ratios. A split inline text run supports movement only. Reset alignment removes the direct refinement for the current device. Sidebar tuning and earlier flow adjustments define its starting composition.

The device's optional `visual` object holds the new adjustment. Block and image targets use a constant additive translate/scale effect. Split inline runs use relative positioning to preserve their line breaks. Previously saved margin, zoom and tuning values continue through their existing paths. Downloads and Studio use the shared portfolio renderer.

Undo and Redo in the header operate on the last 60 model actions in the current tab, including after a confirmed publication. Cmd/Ctrl-Z, Shift-Cmd/Ctrl-Z and Ctrl-Y work outside text inputs. An edit to the same field on a newer revision can prevent reversal. Reset to GitHub and recovery start a fresh history. Guide positions, selection and release operations stay outside history.

A red arrow estimates a newly worsened intersection, clipping boundary or page overflow for that direction. It remains usable. Studio compares text runs and visible media at the current width. Larger displacements and scaling can also request responsive review. Context outside the viewport, occluded layers, rotated artwork and complex image framing require human judgment. The checklist for future agents is in PORTFOLIO-WORKFLOW.md.
