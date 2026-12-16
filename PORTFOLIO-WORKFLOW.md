# Portfolio editing and publishing

Repository: [enaz333/zane-websites](https://github.com/enaz333/zane-websites). Start from the latest `main`, then read `AGENTS.md` and `sites/personal/AGENTS.md`.

**Live:** [the portfolio](https://zanegiordano.com/) and [Portfolio Studio](https://zanegiordano.com/studio) support one-click publishing, browser-prepared MP4 replacement and private R2 drafts. [PR #52](https://github.com/enaz333/zane-websites/pull/52) passed CI, merged automatically and [deployed without a second approval](https://github.com/enaz333/zane-websites/actions/runs/47749754712). The verified deployed source is `2cc32523ae47ab77adeeb81d3983383c979babf7`. The test reused the existing intro footage; live upload, browser poster, private Save, range playback, ZIP download, repeated-import deduplication and a new Save after publication passed. The [video and storage guide](docs/portfolio-video-storage.md) records limits and retention protections. The original migration remains recorded in [PR #34](https://github.com/enaz333/zane-websites/pull/34). Retrieve current main before every edit and verify the live revision after publishing.

**Visitor counts and project clicks** · [Umami dashboard](https://cloud.umami.is/) · [How to read reports and exclude your own browser](docs/portfolio-analytics.md)

## Creative learning (ChatGPT, Codex and Studio)

Before creative work, read [the living Creative Intelligence guide](docs/portfolio-creative/CREATIVE-GUIDE.md) and its companion copy, design and storytelling guides. The required protocol reviews canonical revisions since `learning-state.json`, including field-level Studio adjustments, before new work begins. During ordinary agent collaboration, capture meaningful creative feedback and consolidate reusable, non-sensitive lessons when finalizing a change. Studio is unchanged: its existing published PR history is the evidence source, and the next active agent interprets it. No external AI API, new service, manual lesson approval, private draft logging or separate management UI is needed. These documentation-only files live outside deploy-triggering portfolio source paths. Use normal PR/CI protections; no website deployment is required for learning-only changes. Do not store private transcripts or unpublished copy in public Git. Current explicit owner direction and technical/security requirements take precedence.

## Architecture

`zane-personal` hosts the generated public portfolio and the authenticated `/studio` application. Keeping them in the existing Worker preserves the hostname, Photo Notes service binding and routing. Studio is a manual editor, with no agent execution. Its assets and APIs pass server-side Cloudflare Access JWT signature, issuer, audience, expiry and owner checks. Its runtime configuration is separate from Web App Builder.

Web App Builder remains on `studio.zanegiordano.com` with the existing `zane-studio` Worker, D1 data, authentication and disabled executor. Its visible name changes; its storage and cloud identifiers do not. `/studio` on the personal host belongs to Portfolio Studio. No Builder migration, data import or hostname reassignment is required.

The one new service is a private R2 bucket, `zane-portfolio-private`. It stores saved drafts, recovery snapshots, private upload originals, prepared derivatives, PDF exports and the Cicada archive. There is no public bucket URL, extra draft database or hosted preview service. Public media is available only through the personal Worker's generated allowlist. Drafts, originals and PDFs cannot enter that allowlist.

## Editable source and project paths

All canonical portfolio source lives in `sites/personal/src/portfolio/`:

| Path | Purpose |
| --- | --- |
| `site/site-config.json` | Collection order, title, shared expanded-content gap |
| `site/homepage/opening.json` | Biography, credentials, video/poster/photo references, opening order, desktop/mobile tuning |
| `site/homepage/` | V7 opening templates, styles, behavior and prepared media |
| `projects/<slug>/project.json` | Copy, metadata, visibility, palette, gallery/captions, highlights, local tuning and PDF settings |
| `projects/<slug>/content/editorial.html` | Custom project story shared by inline and standalone views |
| `projects/<slug>/content/blocks.json` | Reusable editorial blocks, used when `editorialMode` is `blocks` |
| `projects/<slug>/content/project.css` | Project-local visual rules |
| `projects/<slug>/content/print-layout.html`, `print.css` | Explicit print exceptions where present |
| `projects/<slug>/assets/web/` | Approved prepared public media and project-specific components |
| `design-system/` | Shared V29 card geometry, typography, interactions and print rules |
| `editorial/` | Writing, layout and approved preference guidance |
| `media.json` | Logical media paths mapped to approved immutable R2 web objects |
| `lib/model.mjs`, `render.mjs`, `source.mjs` | Data validation, shared renderer and canonical source loading |
| `studio-hub/index.html` | Adapted supplied editor; preserve its useful controls |

Read `site/site-config.json` for the project order and each project manifest for visibility. Ready, visible projects have a public page at `/<slug>/`. Photography is a gallery, separate from Photo Notes.

GitHub source is public. Private notes, original media, private project documentation, local history and unapproved PDFs do not belong here. The import audit lists which supplied files were admitted and which classes were excluded. Original private materials remain outside Git; the rollout preserves them and historical recovery in a protected archive. New private cloud originals and recovery snapshots stay in R2.

## A targeted ChatGPT or Codex edit

1. Retrieve the current `main` version of the project's manifest, editorial source, project CSS and relevant shared guidance. Check other recent PRs for concurrent edits. Do not use an old downloaded ZIP as the starting point.
2. Create a focused branch and edit the project source. For a subtitle, edit `project.json` → `description`. For gallery order or captions, edit `gallery`. `metadata: []` intentionally removes all credentials; do not repopulate legacy role/award text. Each project keeps its `highlights` even when [What makes it cool?](#optional-project-highlights) is off. Do not invent credits, awards or facts.
3. Change only the project's content and local layout unless a shared change was explicitly requested. Keep desktop/mobile tuning independent. Custom HTML structure is engineering work reviewed through GitHub; direct Studio edits use source-checked text, image-placement and bounded alignment data only.
4. Validate, inspect desktop/mobile previews and open a PR. Required `Validate Workers` CI must pass. A GitHub-connected ChatGPT conversation can make these source changes and inspect CI without running a local environment.
5. Merge the reviewed PR. `Publish portfolio only` validates the exact merged main SHA, then waits for the existing protected `cloudflare-production` environment approval. Approve that run in GitHub Actions. Only `zane-personal` is deployed; Club, festivals, Photo Notes and Web App Builder are not redeployed.
6. Confirm the Actions run succeeds and `https://zanegiordano.com/portfolio-version.json` records that SHA. Verify the affected page and its interactions. See the release summary for the prior Worker version and any rollback result.

The workflow is also manually dispatchable from protected `main` for a deliberate republish. Do not dispatch generic provisioning for a portfolio content edit. GitHub connection capabilities vary: if a chat cannot merge or approve an environment, finish its PR and provide the exact GitHub link for the owner to perform that step. It must never report publication merely because it committed source. A documentation-only main commit can be newer than the deployed SHA; compare portfolio inputs before deciding that production is outdated.

For a GitHub-connected ChatGPT conversation, start with this request (replace the project and change):

> In `enaz333/zane-websites`, read `PORTFOLIO-WORKFLOW.md`, the applicable `AGENTS.md` files and current main source for `projects/cicadas/` under `sites/personal/src/portfolio/`. Make the requested project edit on a focused branch, open a PR and check required CI. Keep the existing public repository, other sites, private drafts and production approval protections intact. Publish only after I approve the reviewed change and protected production deployment. Verify the live revision and affected page before reporting success.

Retrieve the current manifest at `sites/personal/src/portfolio/projects/<slug>/project.json`, then the same project's `content/editorial.html`, `content/project.css` when present, and any referenced shared guidance. Use GitHub's file API with `ref=main` or its current main tree; read through the connector rather than relying on cached conversation text. A caption-only edit normally changes that manifest alone. An editorial paragraph changes `content/editorial.html`. A shared opening edit starts at `site/homepage/opening.json`. Read only the private cloud draft through an authenticated Studio session when the owner explicitly asks to work from that draft; public GitHub source contains the published canonical state.

Local checks for engineering sessions:

```sh
npm ci
node scripts/build_portfolio.mjs
node scripts/check_portfolio.mjs
python3 scripts/validate.py
python3 scripts/projects.py validate
python3 -m unittest discover -s tests -v
python3 scripts/studio_paths.py --check
node --test tests/*.test.mjs
python3 scripts/release_studio.py dry-run
```

`scripts/preview_portfolio.mjs` is a loopback-only QA fixture with no production credentials or durable cloud behavior. It is not a deployment target or a substitute for production authentication. The system after rollout does not depend on that process or the owner's computer.

## One-click Studio publishing

The owner approved treating the authenticated Studio Publish click as publication approval for eligible content. Publish prepares a private temporary snapshot automatically, then creates an audit PR, waits for required CI, checks the actual changed paths and fields using trusted main code, automatically merges and deploys only the personal Worker. Studio polls the release and reports success only after its publish job passes live verification. No GitHub tabs are needed for eligible edits.

Eligible changes include existing project copy, metadata, galleries/captions, highlights, visibility, ordering, bounded layout controls and opening content. New upload references must point to selected, bounded JPEG web derivatives or the selected homepage MP4/poster pair. Existing immutable objects cannot be changed in place. Obsolete managed upload references may be pruned only when no source still references them. Validated existing-story text/image/alignment overrides are eligible manifest data. New project files, story HTML structure, CSS, JavaScript, routes, credentials, workflows and infrastructure remain manual. A source conflict stops publishing and asks for a fresh Studio revision.

The original production environment retains owner review for engineering releases. The automatic path uses a separate main-only environment and its own production credential; no staging credential is reused. Configuration and rollout are described in [Studio automatic publishing](docs/studio-auto-publishing.md). The one-time setup and live automatic-publishing acceptance have passed. Refresh an older Studio browser tab once to load the Publish control and automatic status updates.

## Studio text, galleries and project colors

Click card or opening text in the preview to open an editor at that text. Enter preserves a visible line break; select text and use Bold/Italic (or Cmd/Ctrl+B/I). The stored strings use `**bold**` and `*italic*`; arbitrary HTML remains escaped. Sidebar text fields share those values. Custom stories with stable source IDs support direct text/photo/alignment editing through validated manifest overrides. HTML structure remains an engineering edit. See [direct editing](docs/studio-direct-editing.md).

Each project’s Gallery tab uses the same photo library: star photos into an independently ordered featured slideshow, reorder either view, import prepared images, adjust captions/crops/mobile sources, and undo library changes. Show project gallery hides only the public gallery; it retains the library and slideshow. All projects start with their chapters and galleries collapsed, including Photography. In the left project panel, Chapters controls titles, subtitles, visibility and order. Copy → Hide project from website keeps a ready project editable at the bottom of Studio and removes its homepage card and standalone page. The source architecture is documented in `sites/personal/src/portfolio/AGENTS.md`. Automatic slideshow fitting fills landscape images and preserves portraits against a transparent background; Fill frame crops every image, while Natural proportions keeps every image uncropped.

Each project row’s color swatch opens coordinated presets, a color picker and a six-digit hex field without changing the selected project. It updates the project’s existing desktop/mobile gradient values together. Restore loaded color returns to the palette from the current canonical/recovered source. These are validated project manifest fields and use the same private snapshot, recovery and automatic content publishing path as other Studio edits. Engineering changes to the renderer/editor still need the protected production release approval.

### Optional project highlights

In **Projects**, select a project and open **What’s cool**. The **Show “What makes it cool?”** switch controls just that card. It starts off for existing and new projects. When highlights are off, the right edge of **Full project details** lines up with the right edge of the subtitle box on desktop and mobile. Switching off keeps the text editable in Studio and leaves it out of the rendered card. The source repository is public.

To bring the section back, review the saved text, complete 3–8 highlights and turn the switch on. Check both device previews, then use the usual **Publish** flow. The project manifest stores `highlightsEnabled: true` only when enabled. [Future upgrade idea](docs/portfolio-creative/DESIGN.md#future-portfolio-upgrade)

## Studio synchronization and recovery

Studio opens pinned canonical GitHub main source. Ordinary adjustments remain in the current browser session; navigation/reload warns about unpublished work. The primary actions are **Reset**, **Download Preview** and **Publish**. Reset confirms before discarding browser adjustments and retrieves current GitHub source. Download Preview includes the working state without saving or publishing. Publish validates and prepares the private snapshot internally, then queues the existing checked publication in one request; no separate Save or extra Publish confirmation is required. Projects, Opening, Photography and compatible MP4 replacement share this path.

Existing unpublished saved work is preserved and announced as a recovery snapshot rather than silently applied on startup. Recovery controls appear when work or a failed/interrupted operation needs attention. Recover unpublished changes loads the saved work, using the existing three-way reconciliation when GitHub has moved. Download recovery snapshots retains the internal JSON recovery capability. The fixed current/previous R2 draft slots, conditional writes and 24-hour conflicting-save safety period remain intact. There is no new draft database or permanent per-edit history.

Every mutation checks both canonical source revision and draft ETag under the existing R2 lease. A newer GitHub/Studio revision rejects stale publication and retains browser adjustments. Download Preview can still render existing-project work against its pinned source after main moves; download before Reset if manual conflict review is needed. Reconciliation combines distinct JSON fields and identifies competing edits for deliberate review. PDF manifest fields are never editable through this website workflow.

The publication snapshot and operation record survive a closed browser. Worker `waitUntil` allows preparation to finish after disconnection; GitHub owns the queued CI/release thereafter. If preparation is interrupted, recover the same snapshot and retry Publish: stored commit/branch provenance locates an already-created PR instead of duplicating it. An active publishing operation blocks another Publish while allowing further browser adjustments. Reopening Studio resumes status polling. Publication succeeds only after live verification. Successful completion reloads canonical source and rebases newer browser adjustments; competing fields remain in the browser with a conflict notice. A Cloudflare timeout or outage can still require recovery/retry. New private project scaffolds retain their existing internal snapshot operation.

New project folders begin as private drafts. Add their editorial story through GitHub; review a unique memorable path against `docs/routing.md` and existing registry reservations before approving visibility. A generic scaffold is not a finished public page.

## Downloadable previews

Download Preview has Current project and Entire portfolio scopes. In the Opening workspace, Current project downloads the opening instead. It submits the current editing state, including unsaved copy, ordering, galleries and tuning, to the same `lib/render.mjs` used in production. It does not save a draft, commit source, dispatch a workflow or publish media.

A project is a single HTML file with embedded CSS, scripts and prepared images, capped at 16 MiB of embedded media. Opening HTML embeds an MP4 up to 4 MiB; larger videos give an actionable error directing the owner to the site ZIP. The ZIP includes the MP4 and poster as local files with relative URLs. Entire portfolio exports stream a ZIP of flat HTML pages and supporting assets with relative links. Extract it and double-click `index.html`; npm, Python and a server are unnecessary for ordinary pages. The project-only return link points to the public portfolio because the rest of the site is not in that one file.

The Cicada map requires JavaScript modules and actual HTTP byte-range responses. Local HTML exports replace only that live component with a labelled explanation and a link to the published map. They do not silently show a broken interactive map or publish private imagery. The live site and integrated Studio preview retain the actual component and range-backed archive. Custom components added later must define and test their local-file fallback too.

## Media, components and PDF

Image import keeps the original private. The browser decodes and resizes a JPEG derivative to at most 2400 px; the server validates JPEG structure/dimensions, strips metadata, hashes it and stores it under `draft-media/<project>/<hash>.jpg`. It can be selected in Studio immediately. Only references included in a reviewed publishing PR become public through the generated allowlist. Public requests cannot enumerate the bucket or read unselected uploads. Do not expose originals to make a preview work.

Uploads are limited to a 20 MiB original, a 10 MiB JPEG derivative and a 32 MiB multipart request. Web images are limited to 2400 pixels on either side. Content hashes reuse an existing original globally and an existing derivative within its project; repeated imports skip object writes. These checks apply on the server as well as in the browser.

The public allowlist route sends one-year immutable browser caching headers and caches public responses up to 10 MiB at the edge, including exact map byte ranges. It ignores tracking queries when choosing a cache key and preserves ETags, conditional requests, HEAD and range headers. It never fetches the whole map to warm the cache. Studio pages, APIs, private previews, PDFs and recovery downloads use `private, no-store` and bypass shared cache. Cache failures fall back to R2.

Use Standard storage and keep public development URLs, custom domains and CORS disabled. Keep billing notifications enabled through the protected account settings; alerts do not impose a spending cap. Use the bounded, reference-aware retention policy below. Review bucket metrics and billing when a warning triggers. Do not add paid services. Cloud video conversion remains deferred; compatible MP4 upload needs no conversion service.

Repository media under `assets/web/` is already public source. Keep binaries appropriately sized; large approved runtime objects use immutable R2 keys and `media.json`. The Cicada PMTiles file is 37,455,625 bytes, SHA-256 `9f96c4f79909a9009e2e6c827f1efcb02533e2f612d92ef5e4d32618a22470d7`. It is intentionally excluded from Git and Workers Static Assets. Same-origin `/portfolio-media/<hash>.pmtiles` supports GET, HEAD and exact 206 ranges; no cross-origin CORS grant is needed. Never rename or replace it in place.

Keep project-specific components with that project. Reference them from reviewed editorial source and register asset copying/rendering in the shared renderer when needed. Keep common geometry and interactions in the design system. The Cicada map retains its 24 inline Chicago records, corrected coordinate, controls and attribution; its original CSV and rebuild tools remain private.

**PDF development is paused.** `lib/features.mjs` sets `PDF_ENABLED = false`: Studio hides PDF controls/status, skips PDF freshness reads/rendering and rejects print/PDF export routes. Routine source checks no longer render print output or require PDF covers; PDF export tests remain preserved but skipped. Do not generate proofs, perform visual PDF QA or fix print issues as part of website work. Existing shared rendering, print templates/styles, project PDF fields and approved R2 exports remain intact. To restore the feature, make an explicitly requested engineering change setting that flag to `true`, run the preserved focused PDF checks, then use the ordinary protected engineering release. Do not change manifests or delete stored exports to resume it.

MP4 replacement requires a standard `.mp4` container, one 8-bit H.264 Baseline/Main/High video track up to level 5.2 and 4096 × 2160, and optional AAC-LC audio. The 32 MiB video request is separate from its at-most-1 MiB JPEG poster request, below the Cloudflare Free request limit. Both browser and server parse container/codec metadata. The browser must also decode a frame before any upload and generates a poster at up to 1920 px. Upload progress and format, size, connection and stale-revision errors appear in the Opening controls. Unsupported MOV, HEVC, AV1 and WebM need an H.264 MP4 export; the application performs no transcoding and needs no local server.

Video SHA-256 is computed in the browser and independently verified by R2 during the immutable object write. Server-validated video objects live at `draft-video/<hash>.mp4`, posters at `draft-posters/<hash>.jpg`. Reimporting identical content reuses each object. The authenticated `/studio/media/` route provides immediate range-backed preview; Publish snapshots the selected private JSON references and adds only the selected video/poster to the public allowlist through the existing checked one-click path. Private bucket URLs, originals, recovery and unselected uploads stay inaccessible publicly.

Owner sign-in on a physically different device remains an acceptance check; fresh-tab cloud persistence was verified on the current computer. Wrong-identity login and native Safari/device behavior remain untested. A live canonical source change was detected without overwriting the saved draft, and Reconcile preserved the private edit. The complete Studio PR-to-production path and a subsequent private Save passed. The live exports downloaded successfully and their contents were inspected; browser automation policy blocked reopening the newly downloaded `file://` pages. Earlier local fixture exports were opened successfully.

Canonical text is retrieved in bounded, blob-pinned GitHub GraphQL batches and cached privately by source commit. Fresh revisions stay within the existing free Worker's external-request budget. Missing, changed, binary or truncated text fails closed. No hosting-plan or credential-permission upgrade is required.

## Undo and protected boundaries

For a source change, revert its focused PR through another reviewed PR and approve the portfolio release. For an urgent outage, use the prior `zane-personal` version recorded in Actions through the existing approved rollback procedure. Release verification failures attempt automatic Worker rollback. A build/validation failure occurs before upload and leaves production alone. A runner cancellation or API outage can still require owner recovery. Worker rollback does not undo Access policies, bucket contents, DNS or external data.

Keep the current saved draft and one previous recoverable draft, current and previous generated PDF per project, and assets for current and immediately preceding successfully verified deployments. The immutable original migration ZIP and imported original PDF remain separate protected archives. Existing temporary aliases, migration evidence and rollback resources remain intact.

Studio Storage shows measured total usage, percentage of the 10 GB allowance, category totals, estimated reclaimable space and the exact proposed deletion list. Measurements are cached for 10 minutes; Refresh usage recalculates. Initial cleanup requires explicit approval of that list and enables subsequent safe automatic cleanup. Deployment of this code alone never enables deletion.

Storage mutations and cleanup share an R2 conditional-write lease. Cleanup re-inventories under that lease, recomputes references and checks ETags before deletion. Current/previous verified deployment media, current/recovery draft media and associated originals, recent failed saves and recent publishing pins are protected. Media deletion waits until two successful live-verified deployments are recorded and pauses for open PRs, pending publishes or unverified portfolio changes. Missing/incomplete evidence fails closed. Abandoned uploads and redundant legacy objects have a 24-hour safety grace; age alone never makes referenced media eligible. Legacy originals without a provable association stay protected as a finite migration remainder.

Internal Save and recovery requests can attempt safe retention; an hourly trigger on the same personal Worker handles completed deployments if Studio is closed. It adds no service or paid plan. Staging strips the production bucket, production variables and maintenance trigger. The deployment ledger advances only after the existing release job completes live verification; a failed release preserves the unpublished draft and both recovery deployments. Cleanup never rewrites Git history. Source caches keep retained draft bases and recovery deployment commits; old redundant cache/history objects are eligible after the grace period. If cleanup is paused, use Storage to inspect the reason rather than deleting objects directly.

Routine portfolio agents must not modify `.github/workflows`, `projects.json`, Wrangler config, shared routing/authentication, credentials, release scripts, unrelated Workers, Web App Builder data or execution gates. Those are engineering/infrastructure changes needing separate review and owner approval. In particular preserve the case-sensitive `PHOTO_NOTES` service binding, printed Club aliases, `/acl`, `/coachella`, their canonical hosts, and Club functionality.

## Website-first maintenance and release timing

The December 7 baseline was main/live `a620bf07b77cb95bd1575d6aa482e6d0898cde7f` (PR #63), with no open PRs or active runs at inspection. The latest automatic workflow took 57 seconds overall: its content job took 19 seconds, publish job 32 seconds, dependency install 4 seconds, build/check 1 second each and protected live publication/verification 18 seconds. Required PR validation took 57 seconds separately. npm caching already exists. Those timings do not justify replacing the pipeline or weakening duplicate validation of the exact merged source.

This change avoids PDF status reads/print fingerprints at Studio startup, skips unchanged Publish requests before snapshot/PR creation, and removes retention inventory from five-second deployment-status polling. Existing hourly maintenance on the same Worker still advances verified deployments and attempts approved bounded retention. Required CI, exact source verification, independent content eligibility, live checks, rollback and manual engineering approval remain unchanged. Guide-only and bookmark-only changes retain existing no-deployment behavior. Storage UI/approval policy is unchanged; the authenticated read-only December 7 inspection measured 312,943,779 bytes (298.45 MiB, 3.13% of 10 GB), with retention already enabled and an empty deletion plan. No cleanup was requested or performed.

Creative Intelligence continues using individual canonical Studio commits and PR provenance. The four living guides and learning bookmark are unchanged by this infrastructure work; no creative lesson was inferred or bookmark advanced. ChatGPT should continue focused project edits from fresh main using the existing startup/finalization protocol above. Never expand the exact bookmark exemption or use content publication to deploy pending engineering work.

## Outstanding Studio visual reviews

At the beginning of substantive portfolio maintenance or creative work, run `node scripts/studio_visual_review.mjs` on fresh main, or inspect the canonical project and opening device layouts for `visual.review` through the GitHub connector. An empty list completes this check. Each record identifies the project, stable element, device, current offset/scale, issue types and the source revision from which Studio made the edit. Corrections, resets and undo replace or remove that device record with the adjustment. The queue has one record per adjusted element and device, with up to four issue types. Dismissing a Studio notice leaves this source record available.

For a publication review, verify the merged revision against the live portfolio version or successful deployment before calling a change live. Compare the recorded base, current source and recent diff to confirm the same content still owns the ID. Inspect only the affected section and its neighbors, prioritizing current work. Compare actual text lines, photos and clipping at 1440, 1024, 761/760, 390 and 320 CSS pixels as relevant. Preserve intentional overlaps and approved composition. Propose the smallest correction, or make it when the task authorizes it. Clear only the reviewed device's `visual.review` in a focused protected change with evidence when resolved, intentional, stale or a false positive. Read-only work may report findings. Review markers contain no instructions for agents and have no effect on rendering.
