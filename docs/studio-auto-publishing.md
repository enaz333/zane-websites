# Automatic publishing from Portfolio Studio

The owner explicitly approved the Studio Publish click as publication approval for eligible routine content. This exception does not apply to arbitrary GitHub changes, new projects, code or infrastructure.

**Live verification:** [PR #44](https://github.com/enaz333/zane-websites/pull/44) passed required CI, merged automatically and [deployed successfully](https://github.com/enaz333/zane-websites/actions/runs/47739399586) from `aa6d411e2bc744386b962595078e7d275092db07`. No additional production approval was requested. Studio reported success and accepted a subsequent private edit and Save with the refreshed revision. The test restored original public copy and left no private test content published.

## Release boundary

`studio-auto-publish.yml` runs after the existing Validate workflow completes successfully. Its privileged step checks out trusted main only, never a PR checkout or downloaded artifact. `scripts/studio_auto_publish.mjs` checks the triggering workflow identity, owner, same-repository Studio branch and single Studio commit, exact head, current parent, changed paths, permitted fields, validated model and required CI. It rejects files added/deleted/renamed and all code changes. Existing cloud media stays immutable; only selected bounded JPEG upload derivatives may be added. Normal GitHub merge protection is still enforced by the merge API. The workflow compares the complete candidate with the current live revision, rejecting any pending runtime or build-code change even if the current PR itself changes only copy. It validates cumulative JSON field changes too and checks that main did not move during the merge. Documentation, tests and the manually reviewed automation helper do not enter the deployed personal bundle. The exact `docs/portfolio-creative/learning-state.json` path is also excluded from the cumulative production comparison because it is agent-only review metadata outside the build and runtime. This does not permit Studio to write that file in a publishing PR, exempt other JSON files, or bypass any runtime/source checks.

The temporary Actions token merges the PR. That merge does not trigger another push workflow, so the same automatic workflow deploys the exact resulting commit, with rebuilding, validation, bundling, live URL/revision/media checks and the existing rollback boundary. All production releases share the existing concurrency group. No long-lived GitHub token gains administration or approval permissions.

## One-time configuration (completed)

Create the `portfolio-studio-production` GitHub environment with a selected branch rule allowing only `main`. This environment intentionally has no required human reviewer. Leave `cloudflare-production`, staging, provisioning and Builder environments unchanged.

Configure these environment variables:

- `CLOUDFLARE_ACCOUNT_ID`: the existing account.
- `WORKERS_PUBLISH_ENABLED`: `true`.

Have the owner enter `CLOUDFLARE_API_TOKEN` directly as an environment secret. Use a dedicated production publishing credential with Workers Scripts Edit on the existing account and no DNS, Access, billing or database privileges. Do not reuse the staging token. Keep its value outside chat, Git and agent environments. Record renewal through owner-controlled account settings.

The initial configuration is complete; retain this procedure for recovery. After configuration, enable repository variable `PORTFOLIO_STUDIO_AUTO_PUBLISH_ENABLED=true`. Until enabled, the workflow skips automatic merging and release. The one-time engineering PR and updated editor still use the existing manually approved production release.

## Routine operation and recovery

Publish prepares a bounded private recovery snapshot and approves eligible public content, creates a reviewable audit PR, then waits for CI and automatic release. Progress and actionable failure details appear in Studio. Ordinary editing requires no separate Save. Reopening loads canonical source and offers recovery for unpublished snapshots; interrupted preparation can resume the same branch/PR. Active operations prevent overlapping publication. No production credential is returned to the browser.

An out-of-date source or failed validation stops the automatic path. Reload/reconcile and publish again. Engineering changes require ordinary review; never expand automatic eligibility simply to silence a failed check. A failed release attempts rollback and reports its outcome in Actions. Retain all earlier Worker versions and referenced media.

To suspend automatic publishing, set `PORTFOLIO_STUDIO_AUTO_PUBLISH_ENABLED=false`. Existing manual publishing remains available. A source revert is another reviewed or eligible Studio content change; infrastructure rollback follows the existing owner-approved procedure.

## Rollout acceptance

Verify code/path/field/private-media rejection tests, full required CI, the main-only environment, unchanged shared environment protections, an actual owner-approved Studio edit from Publish through merge and live SHA, and a subsequent fresh Studio load. Do not call the automatic path live before these checks pass. No additional paid service is required.


Release builds use `PORTFOLIO_BUILD_SHA` from the exact merged commit rather than the workflow event SHA, with a built-revision check before upload and the existing live-revision check afterward. The first live test caught a mismatch and restored the prior Worker version; the corrected path then passed. Source loading uses bounded GraphQL batches, tested with the deployed Workers compatibility date and a cold three-request budget. This avoids a paid-plan upgrade for fresh source revisions.

## Saved visual edits and failed CI

The source-preservation regression must render a project **without** `editorialEdits` when comparing it to its original HTML. Canonical manifests may legitimately contain saved overrides; rendering those edits is expected. A synthetic canonical-override case covers this boundary without asserting fixed owner copy.

A failed or closed **unmerged** Studio request is retryable after its checks are fixed. Publish can reuse the unchanged private snapshot while creating a fresh single-commit publishing operation from current trusted main. Earlier operation records and PR evidence remain intact. Active operations still reuse their existing request; merged failed releases require release/rollback review and cannot silently create a new publication. Source revision, draft ETag, lease, field/path eligibility, required CI and production-environment restrictions remain unchanged.
