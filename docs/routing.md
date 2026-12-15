# Routing

Public HTTP requests to the personal, Club, ACL and Coachella hosts redirect permanently to HTTPS before serving content, preserving path and query. Club's www host redirects directly to its HTTPS apex. Loopback previews keep HTTP. This maintenance behavior requires the approved release recorded in [the baseline](baseline.md); it was not present in the November 30 live checks.

Use lowercase hyphenated slugs for new public URLs under `zanegiordano.com`. The registry maps independent projects to canonical HTTPS URLs and enables their homepage links. Exact short paths with or without a trailing slash redirect temporarily to the canonical URL and carry the original query. Deep paths on independent apps live at the canonical host. Unknown personal paths fall through to assets or the 404 page.

The personal Worker reserves `/portfolio` and `/portfolio/` for a temporary same-origin homepage redirect on GET and HEAD. It preserves the query, adds the fixed fragment `#via=portfolio` and disables redirect caching. The homepage removes the fragment before starting [Umami analytics](portfolio-analytics.md#portfolio-link-opens). This path does not create an independent site or a homepage navigation item.

For an ordinary personal page, use a unique directory under personal `public/` with an index file. Check the planned path against registry slugs, internal routes and assets. Add a direct link when appropriate. Reserve existing paths for signup, assets, infrastructure and Photo Notes. The registry rejects duplicate keys and redirects back to the personal hostname.

The printed URL `https://www.coolstrangersclub.com/photo-notes/` canonicalizes to Club apex and then redirects to personal `/PhotoNotes`. Personal forwards GET and HEAD through `PHOTO_NOTES`, preserving the original request. Preserve case, queries and documented deep aliases. Club routes legacy ACL and Coachella prefixes to their own hosts. Keep temporary migration aliases at 302 pending owner approval. Club's `/BuildFest` remains 301.

## Personal edge settings and rollback

The apex custom domain belongs to `zane-personal`. The proxied `www` CNAME to `uixie.porkbun.com` supports the existing edge redirect and the original parking rollback. The wildcard also points to parking. Other proxied names include ACL, Coachella, Studio and Studio staging. Club uses a separate zone. Leave domain attachments outside Wrangler. Public application and portfolio links should use explicit HTTPS, including URLs shared with first-time visitors.

The following changes require separate production approval. Record the application time and verify each change with real HTTP requests. On December 9 the apex Worker issued its 301, the www 302 discarded the query, the apex response had no HSTS header and the zone TLS floor was 1.0. The Git release does not apply dashboard settings.

| Cloudflare setting | Intended configuration | Rollback |
| --- | --- | --- |
| Single Redirects → existing **www to apex** | Keep `http.host eq "www.zanegiordano.com"`, dynamic target `concat("https://zanegiordano.com", http.request.uri.path)` and status 302. Enable **Preserve query string**. Test HTTP and HTTPS separately. | Restore its recorded prior setting if necessary. Disabling query preservation reintroduces the known defect. |
| Single Redirects → **Personal apex HTTP to HTTPS** | Match `(http.host eq "zanegiordano.com" and not ssl)`. Same dynamic target, status 301, preserve query string. The www rule serves both schemes in one hop. Keep zone-wide Always Use HTTPS off because the zone includes a parking wildcard and separately managed applications. | Disable the apex rule. The personal Worker continues to redirect public HTTP and permits loopback HTTP. |
| Transform Rules → Modify Response Header | Match `(http.host eq "zanegiordano.com" and ssl)`. **Set static** header `Strict-Transport-Security` to `max-age=300`. Leave native zone HSTS off. Its dashboard starts at one month. Check the header once on apex HTTPS success and error responses, and its absence on HTTP and www. | Set the same header to `max-age=0` over working HTTPS. Keep HTTPS and certificates available for at least the previous 300-second lifetime after the last positive policy, then remove the rule. A disconnected browser cannot receive an immediate rollback. |
| SSL/TLS → Edge Certificates → Minimum TLS Version | Set the zone minimum to TLS 1.2 after checking the current host inventory, real visitor protocol usage and certificate coverage. Keep TLS 1.3 enabled. | Restore the recorded prior minimum if a required client loses access. Retest all named hosts. |

The TLS floor affects visitors across the zone. The December 9 dashboard showed 8 TLS 1.2 and about 15,780 TLS 1.3 requests over the previous day, with no TLS 1.0 or 1.1 category shown. Both Studio hostnames and both festival hostnames completed verified TLS 1.2 connections. That sample cannot establish every future client's requirements. Retain IPv6, HTTP/3, Access, the case-sensitive Photo Notes binding and rollback records.

After changes run `python3 scripts/check_public_edge.py` with a working system CA bundle. It checks the real first response to HTTP and HTTPS on the apex and www, the final success or 404, encoded and repeated query values, a single exact HSTS header, verified TLS 1.2 and 1.3 and explicit rejection of TLS 1.0 and 1.1. A local TLS library that cannot offer the legacy protocol makes the negative check inconclusive. Only a peer protocol-version alert counts as a pass. The two portfolio publish workflows run these checks after their existing version-pinned deploy and rollback checks, reporting persistent edge failures as warnings in Actions. Investigate the failing edge check independently before considering a Worker rollback.

For network-specific incidents, compare A and AAAA answers from 1.1.1.1 and 8.8.8.8 and run `curl -4` and `curl -6` with certificate verification from a dual-stack network. Record resolver, address, HTTP status, protocol, UTC time and Cloudflare edge suffix. An IPv4-only runner cannot establish IPv6 availability. Existing release checks cover the portfolio, Photo Notes, printed QR aliases, map byte ranges and published media. For paused signup, verify the public status page and fixture POST tests. Keep live forms untouched.

### If a visitor reports a socket error

Record the exact URL, timestamp with time zone, browser, operating system, network and whether the device recently woke or changed networks. If practical, start a default redacted Chrome NetLog at `chrome://net-export` before clearing caches or restarting. Keep captures private. Try the explicit HTTPS URL, another browser on the same network, and then the same laptop on a phone hotspot. Compare IPv4 and IPv6 on the affected network. A separate diagnostic browser profile can compare QUIC with HTTP/2 if the evidence warrants it. Record a Ray ID when present and correlate the time with Security Events, available request logs and Worker errors.

The professor reached the site by switching from HTTP to explicit HTTPS. The cause of the original socket failure remains unconfirmed. An edge redirect needs an initial connection on port 80. Short apex HSTS avoids that connection only after the browser learns the policy over trusted HTTPS and while that policy is current. Failures before HTTP can leave no Cloudflare request log or Ray ID.

[Cloudflare HTTPS enforcement](https://developers.cloudflare.com/ssl/edge-certificates/additional-options/always-use-https/) · [HSTS settings and rollback](https://developers.cloudflare.com/ssl/edge-certificates/additional-options/http-strict-transport-security/) · [Cloudflare incident capture](https://developers.cloudflare.com/support/troubleshooting/general-troubleshooting/gathering-information-for-troubleshooting-sites/)

The personal portfolio reserves `/open-invitation/` for the exploration reward. Its tuning preview opens through authenticated `/studio/exploration/`.
