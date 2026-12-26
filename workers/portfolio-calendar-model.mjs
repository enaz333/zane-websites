// Date-only strings describe calendar days. Only absolute instants cross zone boundaries.
export const ZONE = 'America/Chicago';
export const DAY = 86400000;
export const CATEGORIES = ['work', 'travel', 'social', 'tasks', 'other'];
export class CalendarError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}
export function requireValue(value, message = 'Check the event details.', status = 422) {
  if (!value) throw new CalendarError(status, message);
}
export const dateOK = (d) =>
  typeof d === 'string' &&
  /^\d{4}-\d\d-\d\d$/.test(d) &&
  d >= '1900-01-01' &&
  d <= '2101-01-01' &&
  !isNaN(Date.parse(d)) &&
  new Date(d).toISOString().slice(0, 10) === d;
export const addDays = (d, n) => new Date(Date.parse(d) + n * DAY).toISOString().slice(0, 10);
export const overlaps = (a, b) =>
  Date.parse(a.start) < Date.parse(b.end) && Date.parse(b.start) < Date.parse(a.end);
const formats = new Map();
function format(zone) {
  requireValue(
    typeof zone === 'string' && /^[a-zA-Z_]+(?:\/[a-zA-Z0-9_+-]+){0,3}$/.test(zone) && zone.length < 80,
    'Choose a valid time zone.',
  );
  if (!formats.has(zone)) {
    try {
      const fmt = new Intl.DateTimeFormat('sv-SE', {
        timeZone: zone,
        year: 'numeric',
        month: '2-digit',
        day: '2-digit',
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit',
        hourCycle: 'h23',
      });
      if (formats.size > 64) formats.clear();
      formats.set(zone, fmt);
    } catch {
      throw new CalendarError(422, 'Choose a valid time zone.');
    }
  }
  return formats.get(zone);
}
export const wall = (time, zone = ZONE) => format(zone).format(new Date(time)).replace(' ', 'T');
// Sample offsets before and after the requested wall clock, then round-trip each candidate.
export function resolve(date, time, zone = ZONE, fold) {
  requireValue(
    dateOK(date) && typeof time === 'string' && /^(?:[01]\d|2[0-3]):[0-5]\d$/.test(time),
    'Check the date and time.',
  );
  const clock = date + 'T' + time + ':00',
    naive = Date.parse(clock + 'Z');
  const offsets = new Set(
    [-DAY * 2, 0, DAY * 2].map((d) => Date.parse(wall(naive + d, zone) + 'Z') - naive - d),
  );
  const candidates = [...offsets]
    .map((offset) => naive - offset)
    .filter((t) => wall(t, zone) === clock)
    .sort((a, b) => a - b);
  requireValue(
    candidates.length,
    'That local time does not exist because the clocks change. Choose another time.',
  );
  requireValue(
    candidates.length === 1 || ['first', 'second'].includes(fold),
    'That time occurs twice. Choose the first or second occurrence.',
  );
  return new Date(fold === 'second' ? candidates.at(-1) : candidates[0]).toISOString();
}
export function range(year) {
  requireValue(Number.isInteger(year) && year >= 1900 && year <= 2100, 'Choose a valid year.');
  return {
    start: resolve(year + '-01-01', '00:00'),
    end: resolve(year + 1 + (year < 2100 ? '-06-01' : '-01-01'), '00:00'),
  };
}
export function interval(e, zone) {
  requireValue(
    dateOK(e.start) && dateOK(e.end) && e.start <= e.end && e.end < '2101-01-01',
    'Check the date range.',
  );
  const start = resolve(e.start, e.startTime, zone, e.startFold),
    end = resolve(e.end, e.endTime, zone, e.endFold);
  requireValue(start < end, 'Choose an end time after the start time.');
  return { start, end };
}
export function clean(value, max, label, { optional = false, multiline = false } = {}) {
  requireValue(
    typeof value === 'string' &&
      (optional || value.trim()) &&
      value.length <= max &&
      !(multiline ? /[\u0000-\u0008\u000b\u000c\u000e-\u001f]/u : /[\p{Cc}\u2028\u2029]/u).test(value),
    'Check ' + label + ' (up to ' + max + ' characters).',
  );
  return multiline ? value : value.trim();
}
export const uuid = (s) =>
  typeof s === 'string' && /^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/.test(s);
export function draft(e, previous = null) {
  requireValue(
    e &&
      CATEGORIES.includes(e.category) &&
      ['blocked', 'open'].includes(e.status) &&
      typeof e.allDay === 'boolean',
  );
  const old = previous ? normalize(previous) : {},
    body = {};
  if (e.title !== old.title) body.summary = clean(e.title, 180, 'the title');
  if (e.notes !== old.notes)
    body.description = clean(e.notes ?? '', 15000, 'the notes', { optional: true, multiline: true });
  if (e.status !== old.status) body.transparency = e.status === 'open' ? 'transparent' : 'opaque';
  if (e.category !== old.category)
    body.extendedProperties = {
      private: { ...previous?.extendedProperties?.private, yearboardCategory: e.category },
    };
  if (
    ['start', 'end', 'startTime', 'endTime', 'allDay'].some((k) => old[k] !== e[k]) ||
    e.startFold ||
    e.endFold
  ) {
    requireValue(
      dateOK(e.start) && dateOK(e.end) && e.start <= e.end && e.end < '2101-01-01',
      'Check the date range.',
    );
    if (e.allDay) {
      requireValue(e.startTime == null && e.endTime == null);
      body.start = { date: e.start };
      body.end = { date: addDays(e.end, 1) };
    } else {
      const { start, end } = interval(e, ZONE);
      body.start = { dateTime: start, timeZone: ZONE };
      body.end = { dateTime: end, timeZone: ZONE };
    }
  }
  return body;
}
export function normalize(e) {
  const allDay = !!e.start.date,
    category = e.extendedProperties?.private?.yearboardCategory;
  const start = allDay ? e.start.date : wall(e.start.dateTime),
    end = allDay ? addDays(e.end.date, -1) : wall(e.end.dateTime);
  return {
    id: e.id,
    etag: e.etag,
    updatedAt: e.updated,
    occurrence: !!e.recurringEventId,
    readOnly: !!(
      e.locked ||
      e.recurrence ||
      e.attendees?.length ||
      e.attendeesOmitted ||
      e.organizer?.self === false ||
      (e.eventType && e.eventType !== 'default')
    ),
    title: e.summary || 'Untitled event',
    notes: e.description || '',
    allDay,
    start: start.slice(0, 10),
    end: end.slice(0, 10),
    startTime: allDay ? null : start.slice(11, 16),
    endTime: allDay ? null : end.slice(11, 16),
    timeZone: ZONE,
    category: CATEGORIES.includes(category) ? category : 'other',
    status: e.transparency === 'transparent' ? 'open' : 'blocked',
  };
}
export function mergeBusy(items, bounds) {
  const result = [];
  const times = items
    .map(({ start, end }) => {
      requireValue(
        Number.isFinite(Date.parse(start)) && Date.parse(start) < Date.parse(end),
        'Availability unavailable.',
        503,
      );
      return {
        start: new Date(Math.max(Date.parse(bounds.start), Date.parse(start))).toISOString(),
        end: new Date(Math.min(Date.parse(bounds.end), Date.parse(end))).toISOString(),
      };
    })
    .filter((x) => x.start < x.end)
    .sort((a, b) => a.start.localeCompare(b.start));
  for (const next of times) {
    const last = result.at(-1);
    if (last && last.end >= next.start) {
      if (next.end > last.end) last.end = next.end;
    } else result.push(next);
  }
  return result;
}
