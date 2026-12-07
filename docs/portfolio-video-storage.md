# Portfolio video replacement and bounded storage

This engineering change replaces the unsupported cloud-conversion placeholder with browser-prepared MP4 import. It preserves the existing protected engineering release and constrained one-click content publishing. Production deployment and the initial existing-storage deletion plan require separate owner approvals.

## Video workflow

1. In Opening, choose Replace video. Use `.mp4`, H.264 Baseline/Main/High up to level 5.2, at most 4096 × 2160 and 32 MiB. Optional audio must be AAC-LC.
2. The shared bounded ISO BMFF parser checks container, tracks and codec configuration in the browser and Worker. The browser also decodes a real frame and creates a JPEG poster up to 1920 px / 1 MiB before upload. Unsupported containers/codecs fail before upload.
3. The browser hashes the video. A raw MP4 request avoids multipart overhead; R2 independently validates its SHA-256 checksum. A separate small request sends the poster, which the server sanitizes and hashes. Both use immutable, deduplicated private keys.
4. The editor changes its working video/poster only after both imports succeed, then previews through authenticated range-serving media routes. Interrupted or stale imports leave the selected video unchanged. Upload progress and actionable errors are shown.
5. Publish prepares the private snapshot automatically and uses the existing PR, CI, independent field/path validation and automatic personal-Worker release. Only the selected bounded homepage MP4/poster and selected project JPEGs are eligible. Existing object metadata and private namespaces cannot be republished under new rules.
6. Opening HTML embeds videos up to 4 MiB, within the existing 16 MiB total inline limit. Larger videos direct the owner to Entire portfolio ZIP. ZIP streams local MP4/poster files and uses relative URLs. Map exports retain their existing explicit fallback.

No transcoding, new paid service, plan upgrade, credential expansion or local runtime dependency is introduced. The 32 MiB request is below Cloudflare's Free 100 MB request ceiling; the lower bound also limits Worker buffering. Existing public URLs and the case-sensitive Photo Notes binding remain intact.

## Retention and initial cleanup

Successful saves rotate fixed `drafts/current.json` and `drafts/previous.json` slots. Conflicting attempted saves can use the legacy recovery namespace for a 24-hour grace. PDF export is paused behind `lib/features.mjs`; existing latest/previous files per project remain protected. Existing legacy recovery/PDF copies are copied into bounded recovery slots before redundant copies become cleanup candidates. The original migration ZIP and imported original PDF are permanently excluded from this cleanup policy.

A conditional-write R2 lease serializes Studio mutations and cleanup. A deployment ledger records current/previous public asset keys only after the corresponding GitHub release has completed its existing live checks. Until two verified deployments are recorded, media deletion is blocked. Failed releases preserve the draft and prior recovery assets.

Cleanup calculates references from both retained deployments, both saved/recovery drafts including their base source, recent conflict snapshots, recent publishing pins and associated original images. Open PRs, pending publishes, unverified main changes or missing verification pause media deletion. Legacy originals without a reliable association remain protected. Uploads receive a 24-hour grace; age alone cannot override a reference.

Storage shows total bytes, percentage of the decimal 10 GB allowance, categories, estimated reclaimable bytes, protected-state reasons and an exact deletion list. Measurements are cached for ten minutes. Clean Up refreshes the plan, displays the list and requires confirmation. A changed plan is rejected and must be reviewed again. Cleanup checks object ETags and deletes at most 100 eligible objects per invocation, reporting the count and bytes; subsequent safe batches finish the remainder.

**Initial deletion is disabled.** The owner must review the actual production plan and explicitly approve it before the initial cleanup enables automatic retention. Deploying the feature does not approve or perform that deletion. Thereafter successful saves, deployment-status checks and an hourly maintenance trigger on the same personal Worker attempt safe cleanup, throttled to ten minutes. Isolated staging strips the production bucket, variables and cron trigger. No Git history is modified.

## Validation before production approval

- Repository JavaScript/Python suites and required source/route/release checks.
- Actual published H.264 fixture: malformed boxes, unsupported codecs/container, streaming size limits, checksum mismatch, deduplication, stale revision, CSRF and private range playback.
- Workers compatibility runtime and real local R2 checksum validation, including a 32 MiB MP4 boundary request.
- Browser: actual file selection, poster generation, replacement playback, private Save, unsupported MOV error and Storage controls.
- HTML export contains matching MP4 bytes and a JPEG poster; streamed ZIP passes CRC checks and contains matching local video/poster files without Studio URLs. Browser automation blocks `file://`, so direct offline playback remains a manual device check.
- Retention: two draft slots, two PDF slots, initial approval gate, changed-plan rejection, lease exclusion, grace period, associated-original protection, verified-deployment advancement, failed-release preservation, open-PR pause and legacy recovery migration.

After approval, deploy only the personal Worker using the existing protected release. Verify owner authentication, video upload/preview/Save/download/one-click Publish and essential live URLs. Then show the actual production deletion plan and obtain the distinct initial-cleanup approval. Keep deletion disabled until that approval arrives.

## Live acceptance

The owner approved PR #47 and the protected personal-only release from `83fb141`. The live content test in [PR #52](https://github.com/enaz333/zane-websites/pull/52) passed CI, merged automatically and [published successfully](https://github.com/enaz333/zane-websites/actions/runs/47749754712), deploying `2cc32523ae47ab77adeeb81d3983383c979babf7` without a second content approval. A fresh Studio tab retrieved the private saved video. A subsequent private Save after publication passed, and the intended below-video biography position was preserved.

The 8,944,610-byte uploaded MP4 matches the existing published intro footage; its 79,705-byte JPEG poster was generated by the browser. Before Publish the public video URL returned 404, while the authenticated Studio preview played it with range support. Unauthenticated Studio API requests redirected to Access. The downloaded live ZIP passed CRC and matching video/poster hash checks with relative local asset URLs; larger single-HTML video downloads showed the intended ZIP guidance. Reimporting identical content left media storage unchanged. Unsupported MOV selection failed before upload.

The live publishing test exposed a missing general-checker rule for Worker-served media and two test fixture assumptions. CI-only PRs #49 and #51 corrected those cases using the existing strict shared validator and publication-independent fixtures. An isolated checkout containing the exact R2 publication payload passed all 72 JavaScript tests and source checks before the final retry; the Python suite contains 82 passing tests. No additional Worker-code correction or paid service was required.

Storage measured about 269.71 MiB (2.83% of the 10 GB allowance) after publication. Both verified deployment roots were recorded, the current/recovery draft slots remained bounded across repeated saves, and the initial deletion plan contained zero objects / zero bytes. That first plan proposed no deletion. Automatic retention requires the owner's separate initial approval in Storage; inspect the current policy status there. Migration archives and unlinked legacy originals remain excluded.

The December 7 website-first inspection read the authenticated Storage report: 312,943,779 bytes (298.45 MiB, 3.13%), automatic retention enabled, zero reclaimable bytes/objects and no blocked reasons. No cleanup or retention-policy change was made. The website-first change pauses new PDF exports while preserving existing objects.
