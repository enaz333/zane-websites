# Portfolio rollout — initial production release completed

The owner approved public publication of the audited 131-file payload `013c810`, private R2, dedicated owner-only Access and restricted server credentials. [PR #34](https://github.com/enaz333/zane-websites/pull/34) was merged, CI and staging passed, and the owner separately approved [production run 47730173712](https://github.com/enaz333/zane-websites/actions/runs/47730173712). That run successfully deployed only `zane-personal` from `efdf418e2c8fced029805d34e2134b09bbca453e`. Portfolio Studio is live with the activation flag enabled. R2 activation and usage-billed terms were separately approved. See [the acceptance record](portfolio-acceptance.md) for completed tests and remaining device/source-round-trip checks. The setup and release procedure below is retained as migration evidence; do not repeat provisioning for routine portfolio edits.

## Completed cloud setup

- Activated R2 and created `zane-portfolio-private` in Standard storage. Public access is disabled: no custom domain, `r2.dev` URL or CORS policy. The default seven-day incomplete multipart abort rule remains enabled. No content-retention deletion rules were added.
- Created the separate Portfolio Studio Access application covering exact `/studio` and `/studio/*` on the personal apex. It has one dedicated exact-owner-email Allow policy, a one-hour session and only the existing identity provider. HTTP Only, binding cookie and path scoping are enabled. Existing Builder and staging Access applications were left intact.
- Signed-out requests to the Studio interface, state API, PDF and recovery paths return the Access challenge. Direct and encoded `/__studio/index.html` return 404. Owner Chrome sign-in now reaches the deployed editor; cloud Save, image import, recovery listing, downloads, PDF and review-PR creation passed.
- Saved all six dedicated runtime settings as encrypted secrets. The owner generated and entered the restricted publishing and PDF credentials directly; their values were not read by the agent. The successful release verified encrypted core settings before upload and their retention, Studio activation, private R2 and Photo Notes bindings inside the rollback boundary afterward. The previous Worker version is retained for rollback.
- Lowered the existing enabled billing email budget alert from $10 to $1. Cloudflare states that this warning does not stop spending. No other paid service was activated.

The approved Cicada map is uploaded at its immutable `published/cicadas/<hash>.pmtiles` key with `application/octet-stream` type and Standard storage. The approved Roses PDF has an unchanged import copy at `pdf/history/roses-of-the-rubble/roses-of-the-rubble.pdf`; a cloud-generated current PDF was checked after launch. The original 228,956,879-byte source ZIP is archived under `private/imports/2026-12-06/Portfolio-Studio.zip`; 422 text members were scanned with no high-confidence credential-pattern findings or credential-shaped member names. The local originals are preserved. Live Worker ranges and map imagery passed, and the downloaded archive hash matched.

The two newly prepared credential forms use 90-day expiry. The GitHub credential is restricted to this repository, Contents and Pull requests read/write, Actions read and required Metadata read. The PDF credential has only Browser Run Edit in the existing account. Record renewal in owner-controlled account settings before expiry; do not copy values into this public documentation. Browser Run is available on the existing free plan without another paid subscription; any upgrade still requires approval. Never send credential values into chat.

## Approved initial rollout scope

1. Keep the existing `zane-personal` Worker and its hostname attachments. Deploy the new generated homepage and nine project pages. Keep `PHOTO_NOTES`, Club aliases/printed QR, festival redirects and all other application Workers intact. The old project directory and paused signup UI are replaced. `/thanks` remains an unavailable signup service; GET explains that signups are paused rather than falsely claiming submission.
2. Create **one private R2 bucket**, `zane-portfolio-private`, in the same account. Do not enable `r2.dev`, public access or a custom domain. Bind only `PORTFOLIO_DATA` to the existing personal Worker. Keep all draft/upload/PDF namespaces private. Seed the already-supplied Cicada runtime archive and approved Roses PDF described below; preserve supplied private source/history in protected archival storage.
3. Create a **dedicated owner-only Cloudflare Access application** for `zanegiordano.com/studio` and its descendants. Use the existing Access team/identity provider, a short session, one exact-email Allow rule and no Bypass or Service Auth rule. Check more-specific and wildcard policies. Do not edit Web App Builder's application or host. Confirm both exact `/studio` and `/studio/…` paths are covered. Direct `/__studio` asset URLs are blocked by the Worker, including escaped spellings.
4. Configure the named server-only runtime secrets below. The review candidate now sets `PORTFOLIO_STUDIO_ENABLED` to `true` in `sites/personal/wrangler.json` and marks the supplied advisory `productionHomeApproved` true after the owner approved the public content. These source settings activate only on the separately approved release. Production remains behind the existing protected GitHub environment gate.
5. Deploy **only `zane-personal`** through `Publish portfolio only` from reviewed protected main. Separately approve the existing private Builder release if its visible rename should go live now. No Builder database migrations, hostname changes or execution activation are proposed.

Cloudflare documents [R2 Worker bindings and conditional/range reads](https://developers.cloudflare.com/r2/api/workers/workers-api-reference/), [public response caching](https://developers.cloudflare.com/workers/runtime-apis/cache/), [Browser Run PDF rendering](https://developers.cloudflare.com/browser-run/quick-actions/pdf-endpoint/) and its [free-plan allowance](https://developers.cloudflare.com/browser-run/pricing/). GitHub's [pull request API](https://docs.github.com/en/rest/pulls/pulls) is used to preserve review and main protection.

## Secrets and permissions

Enter secret values directly in the Cloudflare Worker secret controls or an approved secret-management path; never put them in chat, Git, assets or ordinary agent environments.

| Worker secret | Purpose |
| --- | --- |
| `PORTFOLIO_ACCESS_TEAM_ORIGIN` | Existing `https://<team>.cloudflareaccess.com` origin, no trailing slash |
| `PORTFOLIO_ACCESS_AUD` | New Portfolio Studio application's AUD, separate from Builder |
| `PORTFOLIO_OWNER_EMAIL` | Exact owner identity returned by Access, matching the one Allow rule |
| `PORTFOLIO_GITHUB_TOKEN` | Repository-scoped GitHub credential: Contents read/write, Pull requests read/write, Actions read; no administration, main bypass or workflow write permission |
| `PORTFOLIO_ACCOUNT_ID` | Existing account ID for optional cloud PDF export |
| `PORTFOLIO_BROWSER_TOKEN` | Dedicated account-scoped Browser Run Edit token for optional cloud PDF export; no DNS, Access, Worker or database write permission |

The GitHub credential creates `codex/portfolio-*` review branches and source PRs. It never pushes main, merges a PR or approves a deployment environment. Keep its permissions separate from the existing Builder credentials. Use an appropriate expiry and document owner-controlled renewal. GitHub main must continue requiring `Validate Workers`. Existing `cloudflare-production` reviewers, branch restrictions, deployment credentials and the `WORKERS_PUBLISH_ENABLED` gate stay intact. Routine Worker updates continue using the existing protected release credential. Verify that it can reference this exact R2 binding; any permission change requires separate approval. R2 object seeding/provisioning is a separately approved operation.

## Seed approved cloud objects once

Use the supplied actual archive, not a newly downloaded or rebuilt map:

- Object key: `published/cicadas/9f96c4f79909a9009e2e6c827f1efcb02533e2f612d92ef5e4d32618a22470d7.pmtiles`
- Size: **37,455,625 bytes**.
- SHA-256: **9f96c4f79909a9009e2e6c827f1efcb02533e2f612d92ef5e4d32618a22470d7**.
- Content type: `application/octet-stream`; no content encoding or transformation.
- Source: the owner's supplied `projects/cicadas/assets/web/tree-map/chicago-naip.pmtiles`, outside public Git.

Upload the single supplied approved Roses PDF privately as `pdf/latest/roses-of-the-rubble.pdf` and preserve an import copy under `pdf/history/roses-of-the-rubble/`. Do not upload private notes, original imagery, CSV/JSON location sources, local history or the full supplied ZIP as public assets. Other saved drafts/uploads will be written by the authenticated editor after rollout.

After auditing the original supplied ZIP for credentials, preserve its private source notes, original media and historical recovery material under a private `private/imports/2026-12-06/` key in this bucket or another owner-approved protected archive. This archive is never served by Studio or the public media route. Do not put its contents in public Git. Keep the existing local original too.

After this one-time seed, operation and rendering use GitHub, Worker hosting and private R2. Nothing reads from the owner's Mac.

## Staging and first production release

Review the exact source commit and source audit. Run the README checks and local browser checks. Use the existing protected staging workflow for static/routing verification after owner approval. Its config deliberately strips the private R2 binding and runtime credentials and leaves Studio unavailable; do not claim that a public staging run proves authenticated editing or the R2 map. The actual archive has been tested locally with byte ranges; live R2 behavior is checked after the approved production update and is inside its rollback boundary.

Before production, record current `zane-personal` version, active 100% traffic, current hostname assignments, existing `PHOTO_NOTES` binding and relevant Access policy. Confirm the new bucket and runtime secrets by **names/scopes only**, not values. Verify the exact archive and private PDF have been seeded. Set the Studio activation flag only after the Access policy is ready. Merge the reviewed source, approve the portfolio-only protected release and retain the previous Worker version.

The release independently builds/validates the exact main SHA, captures the previous active version, deploys only the personal Worker and verifies portfolio pages, source revision, protected asset blocking, essential aliases, map ranges and every published cloud object's size. Its verification runs inside the existing automatic rollback boundary. Failed validation/build never uploads a candidate. A failed post-deploy check attempts to restore the prior Worker version. Do not delete any old cloud resource or object during rollout.

## Owner acceptance after release

1. From a signed-out browser, check `/studio`, `/studio/`, `/studio/api/state`, `/studio/api/save`, `/studio/media/projects/cicadas/assets/web/tree-map/cicada-tree-map.js`, `/studio/pdf/roses-of-the-rubble` and a recovery URL. Access should challenge without returning private content. Direct `/__studio/index.html` and encoded variants must not serve the editor. Wrong-identity login must be denied. A Worker 403 alone is not proof that the Access app is configured correctly.
2. On a second computer or phone, sign in as owner. Check both editor workspaces, ordering/visibility, copy/metadata, gallery/captions, What's cool, all desktop/mobile controls and integrated preview.
3. With approval for a synthetic **private** edit, change a project description, upload a small test photo, add it to the gallery, Save and reload. Confirm a second authenticated browser retrieves it and the live public page is unchanged. Do not submit unrelated real forms or publish synthetic content.
4. Download project HTML with an unsaved change and open it directly from disk. Download/extract the complete ZIP and navigate between pages. Confirm no live version or Git commit changed. Confirm the map's explicit local-file fallback.
5. Make a focused real source edit through a GitHub PR and merge it. Reload Studio, confirm the edit appears and that the older saved draft is blocked/recoverable. Reconcile distinct changes, and deliberately exercise a same-field conflict with synthetic private data.
6. Deploy an owner-approved real change through Studio's PR and protected release. Confirm status, exact live source SHA and affected page. Check the map's tiles, cluster/single-pin/reset controls at desktop/mobile sizes, not just its mount or label. Confirm all essential app URLs again.
7. Export a saved project PDF through the configured cloud service and inspect all pages. Preserve the approved Roses PDF and history. Check a deliberately invalid source fails CI before deployment. Confirm the prior Worker version remains available for rollback.

Record each outcome in `portfolio-acceptance.md`; do not mark the migration complete before these owner/cloud checks pass.
