import { celebration, classify, words } from '../sites/personal/src/yearboard/classify.mjs';
import { CATEGORIES, clean, requireValue, uuid } from './portfolio-calendar-model.mjs';

const key = 'yearboard/v1/classification';
export async function settings(bucket) {
  const o = await bucket.get(key);
  return o ? { ...(await o.json()), version: o.etag } : { rules: [], labels: {}, since: null, version: null };
}
export async function configure(bucket, data) {
  const previous = await settings(bucket);
  requireValue(previous.version === data.version, 'Rules changed. Reload and try again.', 409);
  requireValue(Array.isArray(data.rules) && data.rules.length <= 40, 'Use up to 40 rules.');
  const rules = data.rules.map((r) => {
    requireValue(CATEGORIES.includes(r?.category), 'Choose a category.');
    const phrase = clean(r.phrase, 80, 'phrase');
    requireValue(words(phrase).length > 1, 'Use a longer phrase.');
    return { phrase, category: r.category };
  });
  requireValue(new Set(rules.map((r) => words(r.phrase))).size === rules.length, 'Remove duplicate phrases.');
  const labels = {};
  if (data.labels && Object.keys(data.labels).length) {
    for (const k of CATEGORIES) {
      requireValue(
        typeof data.labels[k] === 'string' && uuid(data.labels[k]),
        'Check all five Google label IDs.',
      );
      labels[k] = data.labels[k];
    }
    requireValue(new Set(Object.values(labels)).size === CATEGORIES.length, 'Choose five different labels.');
  }
  requireValue(typeof data.enabled === 'boolean');
  const since = data.enabled ? previous.since || new Date().toISOString() : null;
  const onlyIf = previous.version ? { etagMatches: previous.version } : { etagDoesNotMatch: '*' };
  requireValue(
    await bucket.put(key, JSON.stringify({ rules, labels, since }), { onlyIf }),
    'Reload before saving rules.',
    409,
  );
}
export function tagged(raw, event, config) {
  const p = raw.extendedProperties?.private || {};
  const mapped = CATEGORIES.find((k) => raw.eventLabelId && config.labels?.[k] === raw.eventLabelId);
  const known = CATEGORIES.includes(p.yearboardCategory);
  const cleared = p.yearboardLabel && !raw.eventLabelId;
  if (mapped) return { ...event, category: mapped, source: 'google' };
  if (cleared || raw.eventLabelId || raw.colorId)
    return { ...event, category: cleared ? 'other' : event.category, source: 'custom' };
  if (known) return { ...event, source: 'saved' };
  return { ...event, ...classify(event.title, config.rules) };
}
export function paint(body, category, config, previous = {}, source = 'manual') {
  const id = config.labels?.[category];
  const props = {
    ...previous.extendedProperties?.private,
    ...body.extendedProperties?.private,
    yearboardCategory: category,
  };
  if (id) {
    body.eventLabelId = id;
    props.yearboardLabel = id;
    props.yearboardSource = source;
  }
  body.extendedProperties = { private: props };
  return body;
}
// Apply defaults once, only on new, owner-created single events. Only explicit celebration rules
// default to Busy. Ignore notes and Google's generic "confirmed" status.
export function incoming(raw, event, config) {
  const p = raw.extendedProperties?.private || {};
  if (
    !config.since ||
    !(Date.parse(raw.created) >= Date.parse(config.since)) ||
    !raw.etag ||
    !raw.id ||
    raw.status === 'cancelled' ||
    event.readOnly ||
    event.occurrence ||
    raw.organizer?.self !== true ||
    raw.creator?.self !== true ||
    raw.attendees?.length ||
    raw.attendeesOmitted ||
    p.yearboardWrite ||
    p.yearboardProcessed ||
    p.yearboardCategory ||
    raw.eventLabelId ||
    raw.colorId
  )
    return null;
  const body = {};
  if (!raw.transparency && !p.yearboardAvailability)
    body.transparency = celebration(event.title) ? 'opaque' : 'transparent';
  if (event.source === 'title' || event.source === 'rule')
    paint(body, event.category, config, raw, event.source);
  const props = { ...p, ...body.extendedProperties?.private, yearboardProcessed: '1' };
  body.extendedProperties = { private: props };
  return body;
}
