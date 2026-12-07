# Personal site

Read `PORTFOLIO-WORKFLOW.md` and `src/portfolio/AGENTS.md`. Edit canonical source under `src/portfolio/`, then build with `node scripts/build_portfolio.mjs` from the repository root. Preserve V29 cards and the V7 opening; do not combine the old and new portfolio designs.

Preserve project short URLs, real 404s and the case-sensitive Photo Notes binding. The old homepage directory and paused signup form are replaced; `/thanks` POST remains unavailable. Keep signup paused until an approved backend and consent process are ready.

Portfolio Studio owns `/studio` on the personal hostname. Its activation flag is reviewed in Git and becomes live only through an owner-approved protected release. Every interface/API/media/PDF/recovery request authenticates before storage; direct and encoded `__studio` asset URLs are blocked. R2 is private. Public media must pass the generated allowlist and namespace validation. Do not weaken authentication or add development bypasses to the deployed handler.

Studio has Reset, Download Preview and Publish; no separate manual Save is needed. Keep recoverable snapshots and concurrency protections. PDF functionality is paused behind `src/portfolio/lib/features.mjs`; preserve stored exports and manifest settings without loading PDF status or generating proofs during website work.
