# Project baseline — November 30, 2026

> Historical starting snapshot. The redirect fix is now deployed, all three Studio PRs are merged, and read-only checks verified the old recovery completed. See the [release and Studio closeout](release-2026-11-30.md) for the current state and remaining hosted-test work. The findings below describe the beginning of this review.

The five public sites work over HTTPS in the checks below. The main unfinished work is private Studio, preserved in three draft PRs. Keeping that development paused does not require finishing the app builder or enabling newsletter signup. Two operational loose ends remain: release the prepared HTTP redirect fix, and establish the final state of the original staging recovery.

## Source and review state

- Remote `main` and local `main` match at `9ec27f6439af8c6d2333b9fce8aa411423b706f2` (November 13). This identifies source, not the currently deployed Worker versions.
- The returning checkout was clean at `1ab7bba666b68ac96c2285563e3e5d2b44067f1b`, matching the published `codex/studio-cloud-projects` branch. Its work is preserved remotely.
- Maintenance changes are on `codex/baseline-cleanup`, based on `main`. They add HTTP redirects, correct the browser checklist, and make this baseline discoverable from the README.
- GitHub has no open issues and exactly three open draft PRs at this review. No PR was merged, closed or retargeted during this maintenance pass.

| Draft | Base → branch | What is implemented | Still future development |
| --- | --- | --- | --- |
| [#29](https://github.com/enaz333/zane-websites/pull/29) | `main` → `codex/studio-app-engine` | Recovery/reliability fixes and a persistent local fixture app engine | General application generation and cloud execution |
| [#30](https://github.com/enaz333/zane-websites/pull/30) | #29 → `codex/studio-provider-workspace` | Local iteration, previews, disabled source-pinned patches and a disabled provider adapter | Provider budgets, durable jobs, arbitrary-code isolation and generated-app publication |
| [#31](https://github.com/enaz333/zane-websites/pull/31) | #30 → `codex/studio-cloud-projects` | Owner-scoped D1 projects/requests, fixture versions and restoration | The bridge to the Python engine, interactive cloud previews and a durable remote runner |

Review in order #29 → #30 → #31 if development resumes. PR #29 has [passing GitHub validation](https://github.com/enaz333/zane-websites/actions/runs/43581029734). No PR-triggered runs were returned for the current #30/#31 tips; the validation workflow targets PRs into `main`. Require fresh CI as each PR is retargeted to `main`. Passing local checks do not replace that review.

Older sprint handoffs describe their own milestones. In particular, “push blocked,” pending browser verification, missing local patch export, and unstarted D1 projects are superseded in part by later PRs. They do not describe the whole current stack. Preserve those records and use the table above to navigate them.

## Verified during this review

Node 22.23.2 and Python 3.12.10 were used. The pinned npm install reported zero known vulnerabilities; dependency versions were unchanged.

| Source tested | Results |
| --- | --- |
| Unchanged `main`, using a disposable source archive | Source, registry and route inventory checks; 52 Python tests and 30 Node tests passed |
| Published Studio stack at `1ab7bba` | 203 source checks, registry and route inventory validation; 77 Python tests and 38 Node tests passed; private Studio release dry run passed |
| Maintenance branch | 199 source checks, registry and route inventory validation; 52 Python tests and 31 Node tests passed; all five public staging bundles and the private Studio release dry run passed |

All five public Workers also bundled with generated test-only staging configurations in dry-run mode. The dry run used synthetic settings and did not deploy resources. The suite covers local routing, paused signup, authentication, and recovery simulations. This review did not repeat the prior Docker smoke test or call a paid provider.

### Live HTTPS behavior

Read-only requests verified public content/status markers, exact redirect destinations, and encoded query preservation. Sixty-two distinct HTTPS probes passed:

- Personal homepage, `/PhotoNotes` and its slash/index variants, the old personal alias, and real 404s for missing paths and `/admin`.
- Personal `/acl`, `/coachella` and `/club`, including trailing-slash variants, leading to their canonical destinations.
- Club homepage and redesign retaining the expected Google Form link; `/BuildFest`, both gallery aliases, plugin ZIP and design-brief DOCX.
- Club Photo Notes prefixes in documented case/slash/index/deep variants, festival deep redirects, and the exact documented www QR URL retaining its query through the apex.
- Both festival pages, application scripts and sample Exportify ZIP downloads.
- All six release-probe paths on **each** Studio hostname returning anonymous Access challenges: `/`, `/index.html`, `/studio.js`, `/studio.css`, `/api/projects`, `/api/tasks`. Challenge queries and cookies were not recorded. An anonymous challenge does not verify the owner policy, owner sign-in or the deployed app version.

Chrome confirmed the live personal homepage's seven cards, Side projects filter (three results), All filter (seven), manual carousel navigation, loaded images, and disabled email/consent/submit controls. At a 390px viewport the document width and scroll width were both 390px. The temporary viewport override was reset. Club, Photo Notes, ACL and Coachella rendered. The documented printed-link URL reached personal `/PhotoNotes` with `baseline=a%2Bb` intact.

No form was submitted, donation completed, Spotify authentication attempted, or private subscriber data accessed. A physical printed QR scan over cellular, a full accessibility audit/200% zoom pass, festival import interactions, external case-study destinations, and authenticated Studio smoke tests were not repeated. The reusable [browser checklist](browser-checklist.md) retains those acceptance steps without treating them as a new feature backlog.

## Remaining maintenance

### 1. Publish the prepared HTTP canonicalization fix after separate approval

Read-only HTTP requests to `zanegiordano.com/`, `coolstrangersclub.com/`, `acl.zanegiordano.com/acl/` and `coachella.zanegiordano.com/coachella/` returned **200 with no HTTPS redirect**. HTTPS itself worked. This is the observed live behavior; the local fix has not been deployed.

The maintenance patch redirects these exact public hosts to HTTPS with status 301 and preserves paths and queries before serving assets or forwarding Photo Notes. Club www keeps its direct HTTPS-apex redirect. HTTP loopback previews remain available. The routing regression covers GET, HEAD, encoded queries, repeated parameters, www and local previews.

Before release, review this maintenance diff, obtain protected staging approval, and run the existing staging workflow. Staging uses workers.dev hosts, so it verifies packaging and existing routes; production-host HTTP behavior is covered locally and must be rechecked after the approved production release. The shared routing watch lists select all five public Workers. Record the actual last successful deployed main SHA and each active Worker version; do not infer them from the `main` SHA above. Merge/release through [deployment](deployment.md) and [release automation](release-automation.md), then repeat the four HTTP checks plus the HTTPS/QR checks. Rollback uses those recorded Worker versions. No DNS, domain attachment, zone setting or credential change is needed for the prepared fix.

### 2. Verify the original Studio staging recovery using read-only access

The last [one-time recovery run](https://github.com/enaz333/zane-websites/actions/runs/43520819555) failed in “Close only the original staging task.” Its log contains only the generic diagnostic `Studio staging abort failed`; it does not establish whether the D1 import committed. The later recovery verification improvements are in draft #29. Do not rerun the historical recovery workflow to find out.

Cloudflare was at its sign-in screen during this review. Current D1 state, dispatcher configuration, validator revision, environment protection settings and Worker rollback versions could not be established. These remain explicitly unverified. Once owner-controlled read access is available:

1. Select only `zane-studio-staging`; verify its identity and environment marker against the constants in [abort_studio_staging.py](../scripts/abort_studio_staging.py). Leave production data and configuration alone.
2. Inspect the narrow state/audit queries below, then compare the complete `SNAPSHOT` and `AUDIT` expectations in the recovery script. The reviewed successful terminal state is execution `failed` / `execution_failed`, dispatch `done`, cleared lock, no active dispatch, preserved reservation of `262548`, no recorded token usage, and original queued/running audit events followed by one failed event. Preserve the ledger regardless of outcome; no recorded usage is not billing evidence.
3. Verify `zane-studio-dispatch-staging` is disabled, has no cron or approved test task ID, and still binds the intended staging database/marker. Record its active version and the web Worker's active version privately.
4. Check for the deterministic task branch and PR before any intervention. This review found no matching branch or PR; repeat the check at recovery time.
5. If the final state differs or any read is unavailable, retain the evidence and prepare a separately approved recovery plan. Avoid new dispatches, model calls, ledger resets or replay of the old SQL while the outcome is uncertain.

These queries return only the original synthetic task's execution metadata and audit states, not task text or subscriber information. Run them only against the verified staging database:

```sql
SELECT e.state, e.failure_code, e.finished_at, d.phase,
       d.lock_id IS NULL AS lock_cleared,
       d.lock_until IS NULL AS lock_expiry_cleared,
       d.reserved_micros, d.input_tokens, d.output_tokens,
       (SELECT COUNT(*) FROM execution_dispatch WHERE phase <> 'done') AS active
FROM task_executions e JOIN execution_dispatch d ON e.task_id = d.task_id
WHERE e.task_id = 'd8220ea5-6e14-4397-9fec-0e866f8c13d7';

SELECT state, occurred_at FROM execution_events
WHERE task_id = 'd8220ea5-6e14-4397-9fec-0e866f8c13d7' ORDER BY id;

SELECT staging_id FROM studio_dispatch_environment WHERE id = 1;
```

## Deliberately on hold

Studio's general AI builder, paid provider activation, cloud runners/previews, generated-app publishing and migration 0004 rollout are future product work. Leave the drafts available for review. The paused newsletter remains the approved behavior until a backend and consent process are separately approved. Brand Kit proposals and optional portfolio polish are not baseline blockers.

Keep the legacy `zane-websites` Worker, `zane-stage-*` sets, Netlify backups, migration evidence and temporary 302 aliases. Removing them needs a fresh resource inventory, dependency/rollback review and resource-specific owner approval. Their current account state was not verified here. Do not delete old local branches merely because their names look stale; many were squash-merged and remain historical evidence.

No live configuration, D1 data, deployment, cron, credential or public endpoint activation was changed in this maintenance pass.
