# Browser release checklist

Mark each item PASS / FAIL with date, browser and deployment ID in your launch record. Local source preservation and syntax checks do not complete these checks.

The [November 30 baseline](baseline.md) records the latest maintenance review. This checklist is reusable; unchecked items are verification steps, not automatically unfinished features.

## Club and printed links

- [ ] Both apex and www work over HTTPS and HTTP canonicalizes correctly.
- [ ] Main homepage and alternate redesign retain their content and join flow to the same Google Form. Do not submit an actual membership unless intended.
- [ ] `/BuildFest`, `/buildfest/`, `/buildfest/gallery.html`, plugin ZIP and design-brief download work.
- [ ] Migrated homepage links reach the right new destinations.
- [ ] A real printed QR works on cellular data. Record its exact original URL before scanning through redirects.
- [ ] All listed Photo Notes aliases, slash variants and queries preserve the personal hostname; no exposed upstream or loop.
- [ ] Unrelated club routes behave as in the saved baseline.
- [ ] Historical ACL hostname checked separately if active.

## Personal and paused signup

- [ ] The seven portfolio cards and enabled hosted-project links reach their intended destinations; Photo Notes, Club, ACL and Coachella remain available.
- [ ] HTTP redirects to HTTPS with the path and query preserved.
- [ ] Mobile and desktop layouts are readable without horizontal scrolling; 200% zoom remains usable.
- [ ] Tab through navigation, filters and carousel controls; visible focus is present and manual carousel interaction stops automatic rotation.
- [ ] Email, consent and submit controls remain disabled, consent starts unchecked, and the paused-signup explanation is visible.
- [ ] Local or separately approved staging checks confirm signup POST paths return 503. Do not submit a production form for this check.
- [ ] An unrelated path returns a real 404.

Signup activation is separate future work. Before enabling it, approve a replacement backend and verify consent, validation, duplicate handling, spam controls and retention with synthetic staging data. The historical Netlify form checklist does not describe the current Workers deployment.

## ACL standalone

- [ ] HTTP redirects to HTTPS with the path and query preserved.
- [ ] Open a fresh/private browser at its standalone origin; both weekends and all day posters render.
- [ ] Built-in sample Exportify loads; compare counts/matches with the original app using the same sample.
- [ ] User-provided Exportify file imports with expected matches and schedule interaction.
- [ ] Click artists and schedule controls, inspect linked tracks; persistence/reload works.
- [ ] Each donation entry reaches its intended external destination; stop before making any donation.
- [ ] Scoped headers and existing Cloudflare analytics behavior verified. If analytics dashboard restricts hostnames, add the new hostname there; do not replace the preserved token blindly.

## Coachella standalone

- [ ] HTTP redirects to HTTPS with the path and query preserved.
- [ ] All-days and day views render with poster/overlay alignment intact.
- [ ] Both stylesheets and guide images load from Coachella's own origin, without ACL requests.
- [ ] Sample and user-provided Exportify imports match the baseline; recommendations and artist interactions work.
- [ ] Listening links and all donation destinations work without completing donations.
- [ ] Scoped headers verified.

## Optional Spotify and deployment independence

- [ ] Exact HTTPS callback URIs including trailing slash are registered if direct Spotify is retained.
- [ ] An authorized account can complete auth on each new origin; old callbacks retained through transition.
- [ ] Explain reimport/reconnect after origin change; do not promise browser storage migration.
- [ ] Updating only Photo Notes appears through the personal proxy; revert the test marker afterward.
- [ ] Publish and restore one staging deploy; other projects remain available.
- [ ] Repeat the paused-signup, QR, join and route checks after an approved production release.
