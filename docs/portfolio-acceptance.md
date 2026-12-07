# Portfolio migration acceptance — December 6, 2026

**Status: portfolio and authenticated Studio live.** [PR #34](https://github.com/enaz333/zane-websites/pull/34) was merged, CI and staging passed, and the owner approved [production run 47730173712](https://github.com/enaz333/zane-websites/actions/runs/47730173712). It successfully deployed only the personal Worker from `efdf418e2c8fced029805d34e2134b09bbca453e`. The live revision matches. Browser and cloud checks below passed; remaining owner/device and source round-trip checks are explicitly listed. Other applications and deployment protections were preserved.

## Source and privacy audit

Imported nine ready project manifests, their custom stories/styles/components, referenced prepared media, the V29 design system, V7 opening and supplied editor. The canonical source is `sites/personal/src/portfolio/`. `import-audit.json` records original and current hashes of admitted supplied files. Original images, private project/source notes, raw map CSV/JSON/rebuild tools, local history, archives, frozen references, old exports and unreferenced derivatives were excluded. Twenty prepared images had EXIF/XMP/IPTC/comment or PNG text metadata removed without re-encoding pixels; all EXIF orientation flags were already 1. Original files were untouched. Source/output scans found no credential patterns or active SVG content.

The actual PMTiles identity is recorded in `media.json`, not committed as a binary. The approved supplied Roses PDF remains unchanged outside Git and is now seeded privately with a separate history copy. The original source ZIP is archived privately; the local original remains intact. No real form was submitted.

## Local and browser evidence

- Root source validation and portfolio-specific validation pass. Registered-project validation, generated collision inventory, Python unit tests, JavaScript tests, private Builder dry-run and isolated public staging config/bundle dry-runs pass. Dry-runs do not publish. Socket-based tests ran with local loopback permission after the sandbox initially blocked them.
- New tests cover the authenticated boundary, encoded private asset paths, CSRF, durable-storage API semantics with simulated R2, conditional saves, external GitHub conflicts, three-way reconciliation, recovery downloads, private draft scaffolds, media namespace confinement, exact/suffix/invalid byte ranges, ZIP CRC/navigation, unsaved HTML export, server-only PDF credentials/freshness/history, and review-only publishing. The launch candidate passed 80 Python tests and 54 JavaScript tests. Live Studio publishing was additionally checked through PR #36 below.
- Chrome desktop/mobile QA used a loopback-only fixture with no production credentials. Description editing, Save/reload, multipart image import and gallery persistence, opening editing, integrated unsaved preview, single-project HTML download and direct `file://` viewing, and complete ZIP download and extracted `file://` homepage/project navigation passed. Public card gallery/captions/highlights, expansion/collapse and responsive layout remain the supplied components.
- First project card screenshots are pixel-identical to the supplied Python-generated reference at 1440, 800, 390 and 320 px. Metadata cleanup does not change pixels. No native Safari/device check was performed.
- The actual archive and map rendered decoded imagery with all 24 Chicago records. Cluster selection, a single pin zooming to at least 18, Return to Original View and mobile resize passed locally. Live imagery, clusters, a single location and reset also passed after release, including a 390 px viewport without horizontal overflow. Same-origin archive ranges passed release verification; no cross-origin CORS grant is needed.
- Local HTML exports use an explicit map fallback explaining the HTTP byte-range requirement and linking to the published map. Ordinary galleries, images, scripts and styles are embedded or included in the ZIP. Downloading never saved, committed or deployed changes in tests.
- All nine current PDFs were generated locally with selectable text in landscape Letter (792 × 612 pt), with no measured page overflow after print fixes. All 29 rendered pages were inspected with Poppler. Page counts: Roses 3; Cicadas 4; Neighbors 4; BuildFest 4; ARRR.duino 4; Moonlight Opera 2; Presidio 2; TEDx 3; Photography 3. Live cloud generation then produced a 691,976-byte Roses PDF; all three downloaded pages were rendered and inspected. The approved original Roses PDF is preserved separately in import history. Further editorial print art direction is optional.

## Live baseline verified before changes

Read-only requests passed for Club homepage/redesign, BuildFest page/gallery/downloads, printed Photo Notes aliases (including mixed case, index and deep paths), Photo Notes content and 404 behavior, and legacy festival redirects. Separate probes returned 200 at personal `/PhotoNotes`, ACL `/acl/` and Coachella `/coachella/`. Both slash spellings of personal `/acl` and `/coachella` returned 302 with encoded queries intact. The existing Builder hostname returned its anonymous Access challenge. These results establish the unchanged production baseline; they are not evidence that the new portfolio is live.

## Live Studio and cloud verification

After release, signed-out read-only requests returned Access 302 challenges for `/studio`, `/studio/`, state/save APIs, PDF and an actual recovery path. Direct `/__studio/index.html` and its encoded spelling returned 404. Owner Chrome sign-in loaded the real editor and all nine projects. No authentication bypass was introduced. Wrong-identity and physically separate-device login were not exercised.

A private subtitle edit was saved and retrieved by a freshly opened authenticated tab. A prepared test image was imported into private storage, added to the gallery, captioned and saved. An older tab's Save was rejected with the source/draft conflict message. Recovery listed the saved revisions. The original subtitle and six-image gallery were restored afterward. A public request for the unselected derivative returned 404, and the public Roses page contained none of the private QA markers.

Live Download Preview produced a 1,938,587-byte project HTML containing the unsaved subtitle and a 25,835,331-byte complete ZIP with 46 entries, the private test derivative and relative page/asset paths. ZIP CRC passed. The archive includes the explicit local-file map fallback. These are private review artifacts, excluded from Git. Browser safety policy blocked reopening the new downloads at `file://`; earlier fixture exports were opened directly and navigated successfully.

Studio's Deploy action created [PR #36](https://github.com/enaz333/zane-websites/pull/36) through its server credential. Its diff contained only a trailing space in existing public copy and media-manifest property ordering. [Required CI passed](https://github.com/enaz333/zane-websites/actions/runs/47732242493). The test PR was closed without merging and the editor copy restored; no private test content was published. This initial test verified PR creation and validation. The subsequent automatic-publishing acceptance below completed the live release path.

The original private storage, upload bounds, deduplication and caching controls remain as documented in the workflow. The downloaded map archive's SHA-256 matched its immutable source identity. Release checks verified exact range responses, published object sizes, retained runtime configuration and the Photo Notes binding inside the rollback boundary. Actual cache-hit metrics were not measured.

## Automatic Studio publishing acceptance

The owner approved the Studio Publish click as approval for constrained content. [PR #44](https://github.com/enaz333/zane-websites/pull/44) passed [required CI](https://github.com/enaz333/zane-websites/actions/runs/47739276735), merged automatically and [deployed successfully without another production approval](https://github.com/enaz333/zane-websites/actions/runs/47739399586). The exact live SHA was `aa6d411e2bc744386b962595078e7d275092db07`. Its diff only restored a trailing space in existing public copy. Studio displayed “Portfolio deployed successfully,” refreshed its revision, and a subsequent private edit/Save and restoration passed without reloading. No test wording or private media was published.

A fresh canonical source revision loaded through the live batched GitHub reader. Studio detected its mismatch with an older private draft, showed canonical content and a conflict notice, and live Reconcile preserved the saved copy. Cold source loading is also tested in the real Workers compatibility runtime with a three-request external budget. All 63 JavaScript tests and 80 Python tests pass in required CI, alongside source, portfolio, routing and bundle checks.

The first automatic release intentionally used an invisible copy change for verification. A build/event-SHA mismatch failed the exact live check and successfully restored the prior Worker version. The corrected build pins the merged SHA and verifies it before upload. Current release checks again passed all essential URLs, nine project pages and map ranges. The shared engineering production environment and unrelated Workers remain unchanged. Automatic publishing uses the separate main-only environment and validated content path.

## Requested end-to-end checks

| # | Requirement | Evidence and remaining work |
| --- | --- | --- |
| 1 | New portfolio on live apex | Approved release succeeded; exact live SHA and all nine project pages verified |
| 2 | Essential URLs preserved | Post-deploy checks passed for Club, BuildFest, printed Photo Notes aliases, Photo Notes, ACL and Coachella |
| 3 | Studio at `/studio` | Owner authenticated into the real cloud editor with all nine projects |
| 4 | Anonymous denial for interface/APIs/assets | Live Access challenges, direct/encoded asset 404s and unselected-media 404 verified; wrong-identity login untested |
| 5 | Owner access from another computer | Owner test pending |
| 6 | Change a description | Authenticated live private edit and restoration passed |
| 7 | Upload image and add gallery item | Live private import, selection, caption and Save passed |
| 8 | Reload persistence | Fresh authenticated tab retrieved saved cloud edit; second physical device untested |
| 9 | Save privately without publishing | Live Save passed; public page and deployed SHA unchanged |
| 10 | Individual HTML opens directly | Earlier fixture file test passed; live download contains unsaved state; reopening blocked by browser automation policy |
| 11 | Entire portfolio download | Live streamed ZIP downloaded/extracted; CRC, pages, private image and relative paths checked |
| 12 | Exports reflect editing state/design | Unsaved-state checks and shared renderer/card pixel comparisons pass |
| 13 | Download does not alter live site | Export code/tests have no save, GitHub or deployment mutation |
| 14 | Deploy saved changes to live site | Studio Publish → required CI → automatic merge → automatic production release passed in PR #44; exact live SHA and editor success verified |
| 15 | External GitHub edit appears | Fresh live source change appeared with a conflict notice; live Reconcile preserved the saved edit; same-field conflicts remain covered by simulations |
| 16 | Stale draft cannot overwrite it | Live older-tab Save rejected; external-source and same-field recovery simulations pass |
| 17 | Desktop and mobile | Four local widths, staged desktop/mobile and live mobile map checked; native device/Safari untested |
| 18 | PDF generation | Nine local PDFs/29 pages plus actual cloud Roses PDF/three pages inspected |
| 19 | Map live and downloadable behavior | Live range-backed imagery and controls passed; immutable hash matched; export fallback checked |
| 20 | Failed build preserves live website | Build/validation precede upload; an actual live revision-mismatch failure restored the prior working version |
| 21 | Rollback | Prior/new versions captured; actual failed-release rollback succeeded and the public restored SHA was verified |
| 22 | Builder stays separate and preserved | Visible rename only; existing Worker/auth/database/execution identifiers and data unchanged; separate rename deployment pending |

## Remaining limitations and owner work

The portfolio is live and the cloud editor's save/upload/download/PDF/reconciliation and automatic publishing paths passed. Owner sign-in on another physical device remains. Wrong-identity login and native Safari/device behavior were not tested. A live automatic release failure exercised rollback successfully; no deliberately invalid production build was submitted. The Builder visible rename is prepared in source but was not separately deployed.

Cloud video transcoding is unfinished. The existing prepared opening video is preserved; the control reports that conversion is unavailable instead of depending on a Mac. Updating the prepared MP4 and poster through canonical source remains possible. Large individual HTML exports above 16 MiB of embedded media direct the owner to the full ZIP. The interactive map intentionally requires the live HTTP site; local exports document that fallback. Eligible Studio content creates an audit PR and publishes automatically after CI and independent checks; engineering changes retain manual review and production approval.
