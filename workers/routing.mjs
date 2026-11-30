export const photoNotesPath = '/PhotoNotes';
const photoNotesAliases = new Set(
  ['/photonotes', '/photo-notes'].flatMap(path => [path, path + '/', path + '/index.html']),
);

export function isPhotoNotesAlias(path) {
  return photoNotesAliases.has(path);
}

export function redirect(url, path, status = 302, origin = url.origin) {
  const destination = new URL(origin);
  destination.pathname = path;
  destination.search = url.search;
  return Response.redirect(destination, status);
}

const publicHttpHosts = new Set([
  'zanegiordano.com', 'coolstrangersclub.com',
  'acl.zanegiordano.com', 'coachella.zanegiordano.com',
]);

// Keep HTTP loopback previews available; only upgrade known public hosts.
export function redirectPublicHttp(url) {
  if (url.protocol === 'http:' && publicHttpHosts.has(url.hostname)) {
    return redirect(url, url.pathname, 301, `https://${url.hostname}`);
  }
  return null;
}

// Cloudflare HTML canonicalization is disabled to keep explicit .html URLs.
export function serveAssets(request, assets, url) {
  if (!url.pathname.endsWith('/') || !['GET', 'HEAD'].includes(request.method)) {
    return assets.fetch(request);
  }
  url.pathname += 'index.html';
  return assets.fetch(new Request(url, request));
}
