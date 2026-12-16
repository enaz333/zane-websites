export const path = '/secret-page/';
export const defaults = Object.freeze({
  reveal: 2, goal: 8, photoLimit: 2,
  hint: 'Keep exploring to unlock a secret.',
  unlock: 'You found a secret page',
  code: 'VIP-ZANES-SITE', requestURL: 'https://forms.gle/GocvcowesVVEQqfH6', contactEmail: 'zanegiordano@gmail.com',
  clubCopy: 'Every time I meet someone cool out in the world, I give them one of these cards. That’s how we’ve built a small community of the “coolest strangers” in Austin. Once you sign up, I’ll invite you to meet a few people I think you’d get along with.',
  noteCopy: 'I love taking photos, but I never really knew what to do with them. I’d rather have a photo cherished by one person than scrolled past by fifty. So I started giving them away. I’ll pick one out for you, and you’ll be the only person I ever give it to.'
});
const namespace = 'zane.exploration.v1.';
const configKey = namespace + 'settings';
const stamp = namespace + 'visit.';
const seen = new Set();
let volatileConfig = {};
let store;
for (const kind of ['localStorage','sessionStorage']) {
  try {
    const candidate=window[kind], probe=namespace+'available';
    candidate.setItem(probe,'1'); candidate.removeItem(probe);
    store=candidate; break;
  } catch { /* Try tab storage before using in-memory progress. */ }
}
export function invitationHref() { return store ? path : path+'#invited'; }
export function normalize(config, catalog) {
  const value = {...defaults};
  const number = (key, low, high) => {
    const n = Number(config?.[key] ?? defaults[key]);
    return Number.isFinite(n) ? Math.min(high, Math.max(low, Math.round(n))) : low;
  };
  const count = Object.keys(catalog).length;
  value.photoLimit = number('photoLimit', 0, 5);
  value.reveal = number('reveal', 1, Math.max(1,count));
  const capacity = Object.values(catalog).reduce((sum,n) => sum + 1 + Math.min(value.photoLimit,n), 0);
  value.goal = number('goal', value.reveal, Math.max(value.reveal, capacity));
  for (const [key, limit] of Object.entries({hint:72, unlock:45, code:40, clubCopy:420, noteCopy:420})) {
    if (typeof config?.[key] === 'string') value[key] = config[key].trim().slice(0,limit) || defaults[key];
  }
  // Studio can still preview the placeholder by explicitly clearing the URL.
  if (config?.requestURL !== undefined) value.requestURL = '';
  try {
    const url = new URL(config?.requestURL);
    if (url.protocol === 'https:' && !url.username && !url.password && url.href.length <= 512) value.requestURL = url.href;
  } catch { /* Ignore blank or malformed overrides. */ }
  const address = config?.contactEmail ?? defaults.contactEmail;
  value.contactEmail='';
  if (typeof address === 'string' && address.length<=254 && /^[^\s@<>?&#:]+@[^\s@<>?&#:]+\.[^\s@<>?&#:]+$/.test(address.trim())) value.contactEmail=address.trim();
  return value;
}
export function settings(catalog) {
  let config = volatileConfig;
  try { config = JSON.parse(store?.getItem(configKey) || 'null') || config; } catch {}
  return normalize(config, catalog);
}
export function saveSettings(config, catalog) {
  volatileConfig = normalize(config, catalog);
  try { store.setItem(configKey, JSON.stringify(volatileConfig)); return true; } catch { return false; }
}
function loadVisits() {
  if (!store) return;
  try {
    for (let i=0; i<store.length; i++) {
      const key=store.key(i);
      if (key?.startsWith(stamp)) seen.add(key.slice(stamp.length));
    }
  } catch {}
}
loadVisits();
export function record(catalog, project, photo) {
  if (!Object.hasOwn(catalog, project)) return false;
  const keys = [project];
  if (photo) {
    try {
      const url = new URL(photo, location.href);
      if (url.origin === location.origin && url.pathname.length < 400) keys.push(project + '|' + url.pathname);
    } catch {}
  }
  let changed = false;
  for (const key of keys) {
    if (seen.has(key)) continue;
    seen.add(key);
    // Each discovery has its own key so simultaneous tabs cannot overwrite each other.
    try { store?.setItem(stamp + key,'1'); } catch {}
    changed = true;
  }
  return changed;
}
export function progress(catalog, config) {
  let points=0, projects=0;
  for (const slug of Object.keys(catalog)) {
    if (!seen.has(slug)) continue;
    projects++;
    let photos=0;
    for (const key of seen) if (key.startsWith(slug+'|')) photos++;
    points += 1 + Math.min(config.photoLimit, photos);
  }
  return {projects, points:Math.min(config.goal,points), revealed:projects>=config.reveal, unlocked:projects>=config.reveal && points>=config.goal};
}
export function resetProgress() {
  loadVisits();
  for (const key of seen) { try { store?.removeItem(stamp + key); } catch {} }
  seen.clear();
}
export function onChange(refresh) {
  addEventListener('storage', e => {
    if (e.key !== null && !e.key.startsWith(namespace)) return;
    seen.clear(); loadVisits(); refresh();
  });
  addEventListener('pageshow', e => { if (e.persisted) { seen.clear(); loadVisits(); refresh(); } });
}
