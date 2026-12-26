import { isPhotoNotesAlias, photoNotesPath, redirect, redirectPublicHttp, serveAssets } from './routing.mjs';
import { projectRedirect } from './project-directory.mjs';
import {retentionMaintenance} from './portfolio-retention.mjs';
import {contact} from './portfolio-contact.mjs';
import calendar, {maintain as calendarMaintenance, sortCalendar} from './portfolio-calendar.mjs';
import studio from './portfolio-studio.mjs';
import { publicObject, seekableVideo } from './portfolio-storage.mjs';
import videoSizes from '../sites/personal/src/portfolio-video-sizes.json' with { type: 'json' };
import portfolioMedia from '../sites/personal/src/portfolio-media.json' with { type: 'json' };

export default {
  async scheduled(event,env,ctx) {
    if (event.cron === '*/5 * * * *') {
      ctx.waitUntil(sortCalendar(env).catch(()=>console.warn('Yearboard auto-sort unavailable.')));
      return;
    }
    ctx.waitUntil(retentionMaintenance(env).catch(()=>{}));
    ctx.waitUntil(calendarMaintenance(env).catch(()=>console.warn('Yearboard maintenance unavailable.')));
  },
  async fetch(request, env, ctx) {
    const url = new URL(request.url);
    const httpsRedirect = redirectPublicHttp(url);
    if (httpsRedirect) return httpsRedirect;
    // Assets may decode escaped paths. Classify private paths before forwarding any spelling to Assets.
    let guardedPath = url.pathname;
    try {
      for (let i = 0; i < 4; i++) {
        const decoded = decodeURIComponent(guardedPath).replaceAll('\\', '/');
        guardedPath = new URL('https://guard.invalid' + decoded).pathname;
        if (decoded === guardedPath && !guardedPath.includes('%')) break;
      }
    } catch { return new Response('Invalid path.', { status: 400 }); }
    if (guardedPath.includes('%')) return new Response('Invalid path.', { status: 400 });
    // Private assets are fetched internally by the authenticated handler only.
    if (guardedPath === '/__studio' || guardedPath.startsWith('/__studio/')) {
      return new Response('Not found.', { status: 404 });
    }
    if (url.pathname === '/calendar' || url.pathname.startsWith('/calendar/') ||
        url.pathname === '/studio/yearboard' || url.pathname.startsWith('/studio/yearboard/')) {
      return calendar(request, env, ctx);
    }
    if (guardedPath === '/studio' || guardedPath.startsWith('/studio/')) {
      if (env.PORTFOLIO_STUDIO_ENABLED !== 'true') return new Response('Not found.', { status: 404 });
      return studio(request, env, ctx);
    }
    if (url.pathname === '/api/contact') return contact(request, env);
    if (url.pathname.startsWith('/portfolio-media/')) {
      const media = portfolioMedia[url.pathname];
      if (!media || !['GET', 'HEAD'].includes(request.method)) return new Response('Not found.', { status: 404 });
      return publicObject(request, env.PORTFOLIO_DATA, media, ctx);
    }
    if (isPhotoNotesAlias(url.pathname)) {
      return redirect(url, photoNotesPath);
    }
    if (url.pathname === photoNotesPath || url.pathname.startsWith(photoNotesPath + '/')) {
      if (!['GET', 'HEAD'].includes(request.method)) {
        return new Response(null, { status: 405, headers: { Allow: 'GET, HEAD' } });
      }
      return env.PHOTO_NOTES.fetch(request);
    }
    if (request.method === 'POST' && ['/thanks', '/thanks/', '/thanks/index.html'].includes(url.pathname)) {
      return new Response('Project update signups are currently unavailable.', {
        status: 503,
        headers: { 'Cache-Control': 'no-store' },
      });
    }
    if (request.method === 'GET' || request.method === 'HEAD') {
      if (url.pathname === '/portfolio' || url.pathname === '/portfolio/') {
        // Preserve the query verbatim. The homepage consumes this fixed fragment once.
        url.pathname = '/';
        url.hash = 'via=portfolio';
        return new Response(null, {status: 302, headers: {Location: url.href, 'Cache-Control': 'no-store'}});
      }
      const project = projectRedirect(url, env.STAGING_PROJECT_ORIGINS);
      if (project) return project;
      // Ordinary pages use /slug/ with an index.html. Preserve queries and
      // verify that the directory exists before redirecting.
      if (/^\/[a-z0-9]+(?:-[a-z0-9]+)*$/.test(url.pathname)) {
        const asset = new URL(url);
        asset.pathname += '/index.html';
        const found = await env.ASSETS.fetch(new Request(asset, { method: 'HEAD' }));
        if (found.ok) return redirect(url, url.pathname + '/');
      }
    }
    const response = await serveAssets(request, env.ASSETS, url);
    if (Object.hasOwn(videoSizes, url.pathname) && (request.method === 'GET' || request.method === 'HEAD')) {
      return seekableVideo(request, response, videoSizes[url.pathname]);
    }
    return response;
  },
};
