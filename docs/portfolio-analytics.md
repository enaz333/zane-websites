# Portfolio analytics with Umami

[Open Umami Cloud](https://cloud.umami.is/) and sign in with the account that owns **zanegiordano.com**. Choose **Websites → zanegiordano.com** and set the date range. The overview shows estimated visitors, visits, page views, referrers, devices and locations. The dashboard is separate from Portfolio Studio.

## Portfolio link opens

Share `https://zanegiordano.com/portfolio` to measure visits through this link. It redirects directly to the homepage. To see when the link was opened, choose a date range in [Umami → Events → Activity](https://cloud.umami.is/analytics/us/websites/353a8fe9-edb6-48e6-a309-9cd66868e3de/events/activity) and look for `portfolio-link-open`. Each open is separate from the normal homepage view.

An eligible browser records one open when the page becomes visible. Refreshing the clean homepage or following a regular portfolio link adds no link event. Returning through `/portfolio` can count again. Owner exclusions and privacy preferences still apply. Simple link checks without JavaScript produce no event. Automated browsers and forwarded links can count, so an open cannot establish who followed the link or whether they reviewed the portfolio.

## Which projects do people open?

1. Open [**Events**](https://docs.umami.is/docs/track-events), filter by `project-open`, then choose **Properties → project**. Compare the counts for each project. For example, `cicadas` means someone expanded Cicadas on the homepage.
2. To account for project order, repeat with `project-seen` for the same dates. Divide each project’s opens by its appearances. For example, 12 opens from 60 appearances gives a 20% open rate.
3. For visits through links made with **Projects → Copy link**, filter **Events** by `project-link-open` and choose **Properties → project**.
4. Look in **Pages** for visits to standalone project URLs such as `/cicadas/`.

A copied project link jumps to its card on the homepage. An eligible browser records the event when the page becomes visible and clears the tracking marker from the address. Reloading that address and navigating through the Projects menu add no project link event.
Each interaction counts once per project per page load. Closing and reopening a card leaves its count unchanged. A reload starts a fresh count. The open rate measures page loads, so one visitor can contribute more than once. Blockers and privacy preferences can reduce the totals.

| Event | What counts |
| --- | --- |
| `project-seen` | At least 25% of the homepage card enters the viewport, or the visitor opens it first. |
| `project-open` | The visitor expands **Full project details** on the homepage. |
| `project-link-open` | The visitor opens a link created with the Projects menu’s copy button. Filter by `project`. |
| `highlights-open` | The visitor opens **What makes it cool?** on a card with [highlights enabled](../PORTFOLIO-WORKFLOW.md#optional-project-highlights). |
| `gallery-use` | The visitor interacts with a project’s photos. Additional swipes or images count together. |
| `chapter-open` | The visitor opens a chapter. Filter by `project` and `chapter`. Each chapter counts separately. Chapters already open at load contribute nothing. |
| `contact-open` | The contact panel opens. No form contents or submission events are collected. |
| `invitation-unlocked` | A discovery unlocks the invitation. Revisiting an already unlocked site adds nothing. |

## Exclude my own visits

After the analytics release, open [Portfolio Studio](https://zanegiordano.com/studio) once in each browser profile **before browsing the public site**. Loading the authenticated editor sets Umami’s [browser exclusion flag](https://docs.umami.is/docs/exclude-my-own-visits) automatically. Studio itself never loads the tracker.

On a phone or any browser where you skip Studio, open [Exclude this browser](https://zanegiordano.com/#analytics-off). A message confirms the exclusion. The page removes the fragment so the address is safe to share. This link excludes anyone who uses it, so share the ordinary homepage with visitors.

- Repeat for each device, browser, profile and private browsing session. Clearing site data removes the preference. Exclusion affects future activity only.
- To verify, check **Local Storage → https://zanegiordano.com** in developer tools for `umami.disabled` set to `1`. Reload the homepage and confirm the Network panel shows no Umami requests.
- To undo only this setting, remove `umami.disabled` from that browser’s local storage and reload. Opening Studio sets it again. Use a separate profile for testing.

## Privacy and access

The public homepage and published project pages use [Umami Cloud](https://docs.umami.is/docs/metric-definitions) to measure traffic and engagement. The tracker receives the public path, page title, referring origin, screen dimensions, language and standard browser request metadata. Umami processes IP and browser information to estimate location and distinguish visits. Custom properties are limited to public project and chapter IDs. The integration omits query strings, URL fragments, referring paths, photo URLs and contact fields. It does not assign visitor account IDs, record sessions or generate heatmaps.

The site skips collection in previews, downloads, frames, development and staging, when it cannot read the browser preference, and for Global Privacy Control or Do Not Track. This is an opt-out setup. It does not ask for affirmative consent. Before activation, review privacy notice and consent requirements for the intended audience.

Keep dashboard access private to the owner. The [Hobby plan](https://umami.is/pricing) currently retains six months of analytics and pauses collection at 100,000 monthly usage events. Page views, custom events and individual event properties count toward that limit. For earlier removal, the owner can request deletion using [Umami’s privacy contact](https://umami.is/privacy). Get explicit approval before deleting data. Never put dashboard exports, account credentials or API keys in Git.

## Maintenance

- [Analytics module](../sites/personal/src/portfolio/exploration/analytics.mjs) holds the public website ID and loads the hosted script. [The public banner](../sites/personal/src/portfolio/exploration/banner.mjs) starts it and reports invitation unlocks. [The authenticated editor](../sites/personal/src/portfolio/studio-hub/index.html) sets the owner preference. New published projects use the same events automatically.
- Run the [repository checks](../README.md), then run `node tests/portfolio-analytics-browser.mjs` with `PORTFOLIO_BROWSER_MODULE` pointing to Playwright’s module and `PORTFOLIO_CHROME` to Chrome. The browser test serves built pages offline, intercepts the tracker and captures events locally. Set `PORTFOLIO_UMAMI_FIXTURE` to a local copy of the public tracker to exercise that exact script.
- Release through the protected personal Worker workflow after approval. Check the dashboard after normal visitor activity begins. For missing data, check the selected dates, domain, browser exclusion, blocking extensions and monthly usage. Tracking starts with the release and cannot recover earlier clicks.
- To roll back, revert the integration through the normal protected release. Removing the integration stops future reports. Existing data follows the account’s retention settings.
