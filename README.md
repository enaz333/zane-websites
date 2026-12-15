# Zane’s websites

[enaz333/zane-websites](https://github.com/enaz333/zane-websites) is the source of truth for five Cloudflare Workers. The older Netlify kit records the migration history.

Returning after a break? Start with the [current release and Studio status](docs/release-2026-11-30.md). The [original November 30 baseline](docs/baseline.md) preserves the findings before cleanup.

**Portfolio analytics** · [Open Umami Cloud](https://cloud.umami.is/) or [find the most popular projects and exclude your own visits](docs/portfolio-analytics.md).

For an everyday edit, describe the page and desired change. Edit its files in `sites/<project>/public/`, preview locally, run the checks below and open a PR. Shared request handling lives in `workers/`. The [project map](docs/projects.md) identifies each site and its public URL.

For the new personal portfolio, follow [PORTFOLIO-WORKFLOW.md](PORTFOLIO-WORKFLOW.md). Its canonical editable source is `sites/personal/src/portfolio/`; public HTML is generated. The [rollout checklist](docs/portfolio-rollout.md) records the initial owner approvals still needed. Web App Builder remains the separate private app on its existing hostname.

Use Python 3.12 and Node.js 22.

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

Preview personal and Photo Notes together with `npx --no-install wrangler dev -c sites/personal/wrangler.json -c sites/photo-notes/wrangler.json`. For a standalone site, pass its own config. Local preview does not establish live DNS, TLS or third-party integration health.

See [agent instructions](AGENTS.md), [architecture](docs/architecture.md), [routing](docs/routing.md), [deployment and recovery](docs/deployment.md), [new projects](docs/new-project-guide.md), and [security](SECURITY.md).
