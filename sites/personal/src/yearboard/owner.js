const CATEGORIES = {
  work: { label: 'Work', color: '#8c622d' },
  travel: { label: 'Travel', color: '#317b9a' },
  social: { label: 'Social', color: '#ac527d' },
  tasks: { label: 'Tasks', color: '#d50000' },
  other: { label: 'Other', color: '#6c8472' },
};
function syncChoices() {
  $('categoryChoices')
    .querySelectorAll('button')
    .forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.category === category)));
  $('availabilityChoices')
    .querySelectorAll('button')
    .forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.status === status)));
}
function rangeDates(start, end) {
  $('startDate').value = start;
  $('endDate').value = end;
  $('endDate').min = start;
}
function syncMulti() {
  $('multiDay').setAttribute('aria-pressed', String(multi));
  $('endField').hidden = !multi;
  $('dateControl').classList.toggle('multi', multi);
  $('startLabel').textContent = multi ? 'Start date' : 'Date';
  if (!multi) $('endDate').value = $('startDate').value;
}
function syncTime() {
  $('timeToggle').setAttribute('aria-pressed', String(!allDay));
  $('timeToggle').textContent = allDay ? '+ Add time' : 'Remove time';
  $('timeFields').hidden = allDay;
  $('timeZoneLabel').textContent = timeZone;
}
function syncPaper() {
  const d = fromKey($('startDate').value);
  if (!Number.isNaN(d.valueOf())) $('eventPaper').style.setProperty('--month', COLORS[d.getUTCMonth()]);
}
function modalVisibility(mode) {
  openPanel();
  $('sortPanel').hidden = mode !== 'rules';
  $('reviews').hidden = mode !== 'review';
  modalMode = mode;
  $('dayView').hidden = mode !== 'day';
  $('dayFooter').hidden = mode !== 'day';
  $('eventForm').hidden = mode !== 'edit';
  $('dialogBackdrop').hidden = false;
  $('dialog').scrollTop = 0;
}
function openDay(k) {
  dayContext = k;
  selectedDate = k;
  refreshSelection();
  $('dialogTitle').textContent = fullDate.format(fromKey(k)).split(', ' + fromKey(k).getUTCFullYear())[0];
  $('dialogKicker').textContent = k.slice(0, 4) + ' · Day events';
  const list = $('dayList');
  list.replaceChildren();
  const es = visibleEventsFor(k);
  $('emptyDay').hidden = es.length > 0;
  for (const e of es) {
    const heading = document.createElement('h3');
    heading.className = 'event-hours';
    heading.textContent = e.allDay ? 'All day' : timeOnDate(e, k) || 'All day';
    list.append(heading);
    const b = document.createElement('div');
    b.className = 'day-list-item' + (e.status === 'blocked' ? ' blocked' : '');
    b.style.setProperty('--category', CATEGORIES[e.category].color);
    const dot = document.createElement('i');
    dot.className = 'category-dot';
    dot.setAttribute('aria-hidden', 'true');
    const body = document.createElement('span');
    body.className = 'list-body';
    const title = document.createElement('strong');
    title.textContent = e.title;
    const meta = document.createElement('span');
    meta.className = 'list-meta';
    meta.textContent =
      CATEGORIES[e.category].label +
      ' · ' +
      (e.status === 'blocked' ? 'Blocked' : 'Open') +
      (e.start !== e.end ? ' · ' + eventRange(e) : '');
    body.append(title, meta);
    if (e.notes) {
      const note = document.createElement('span');
      note.className = 'list-note';
      note.textContent = e.notes;
      body.append(note);
    }
    if (e.readOnly) {
      meta.textContent += ' · Manage in Google Calendar';
      b.append(dot, body);
      list.append(b);
      continue;
    }
    if (e.occurrence) meta.textContent += ' · One occurrence';
    const actions = document.createElement('div');
    actions.className = 'list-actions';
    const edit = document.createElement('button');
    edit.type = 'button';
    edit.className = 'list-edit';
    edit.textContent = 'Edit';
    edit.setAttribute('aria-label', 'Edit ' + e.title);
    edit.addEventListener('click', () => openEditor({ event: e, context: k }));
    const del = document.createElement('button');
    del.type = 'button';
    del.className = 'list-delete';
    del.textContent = '×';
    del.setAttribute('aria-label', 'Delete ' + e.title);
    del.addEventListener('click', () => removeEvent(e));
    actions.append(edit, del);
    b.append(dot, body, actions);
    list.append(b);
  }
  modalVisibility('day');
  $('closeDialog').focus({ preventScroll: true });
}
function openEditor({ date, event, context = null } = {}) {
  editingEvent = event;
  requestKey = crypto.randomUUID();
  resetFolds();
  $('reloadEvent').hidden = true;
  editingId = event?.id || null;
  dayContext = context;
  const start = event?.start || date || today,
    end = event?.end || start;
  category = event?.category || 'other';
  status = event?.status || 'open';
  pinned = false;
  availabilityPinned = false;
  $('categoryHint').textContent = event?.suggestion
    ? 'Suggested category · ' + CATEGORIES[event.suggestion].label
    : '';
  multi = end !== start;
  allDay = event?.allDay !== false;
  timeZone = event?.timeZone || DEFAULT_ZONE;
  rangeDates(start, end);
  syncMulti();
  $('startTime').value = event?.startTime || '09:00';
  $('endTime').value = event?.endTime || '10:00';
  syncTime();
  syncPaper();
  syncChoices();
  $('eventTitle').value = event?.title || '';
  $('eventNotes').value = event?.notes || '';
  $('dialogTitle').textContent = event?.occurrence
    ? 'Edit this occurrence'
    : event
      ? 'Edit event'
      : 'New event';
  $('dialogKicker').textContent = event ? eventRange(event) : fullDate.format(fromKey(start));
  $('deleteEvent').hidden = !event;
  $('formError').hidden = true;
  $('cancelEvent').textContent = context ? 'Back' : 'Cancel';
  modalVisibility('edit');
  if (!mobile()) $('eventTitle').focus({ preventScroll: true });
  else $('closeDialog').focus({ preventScroll: true });
}
function renderSearch() {
  const q = $('searchInput').value.trim().toLowerCase(),
    results = $('searchResults');
  results.hidden = !q;
  results.replaceChildren();
  grid.classList.toggle('grid-searching', !!q);
  const ys = year + '-01-01',
    ye = year + '-12-31';
  const found = events
    .filter(
      (e) =>
        e.start <= ye &&
        e.end >= ys &&
        (!blockedOnly || e.status === 'blocked') &&
        (e.title + ' ' + e.notes + ' ' + CATEGORIES[e.category].label).toLowerCase().includes(q),
    )
    .sort((a, b) => a.start.localeCompare(b.start));
  const ids = new Set(found.map((e) => e.id));
  cellMap.forEach((b, k) =>
    b.classList.toggle('search-match', !!q && visibleEventsFor(k).some((e) => ids.has(e.id))),
  );
  if (!q) return;
  if (!found.length) {
    const note = document.createElement('div');
    note.className = 'search-empty';
    note.textContent = 'No matching events';
    results.append(note);
    return;
  }
  for (const e of found.slice(0, 50)) {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'search-result';
    const title = document.createElement('strong');
    title.textContent = e.title;
    const meta = document.createElement('span');
    meta.textContent = eventRange(e);
    b.append(title, meta);
    b.addEventListener('click', () => {
      if (mobile()) closeSidebar();
      focusBack = b;
      selectedDate = e.start < ys ? ys : e.start;
      jumpTo(selectedDate);
      refreshSelection();
      openDay(selectedDate);
    });
    results.append(b);
  }
}
$('blockedFilter').addEventListener('change', (e) => {
  blockedOnly = e.target.checked;
  refreshEvents();
});
$('addOnDay').addEventListener('click', () => openEditor({ date: dayContext, context: dayContext }));
$('cancelEvent').addEventListener('click', () => {
  if (dayContext) openDay(dayContext);
  else closeDialog();
});
$('multiDay').addEventListener('click', () => {
  multi = !multi;
  syncMulti();
  if (multi) {
    $('endDate').value = $('endDate').value || $('startDate').value;
    $('endDate').min = $('startDate').value;
    $('endDate').focus();
  }
});
$('timeToggle').addEventListener('click', () => {
  allDay = !allDay;
  syncTime();
  $('formError').hidden = true;
  if (!allDay) $('startTime').focus();
});
$('startTime').addEventListener('input', () => ($('formError').hidden = true));
$('endTime').addEventListener('input', () => ($('formError').hidden = true));
$('startDate').addEventListener('change', () => {
  const start = $('startDate').value;
  $('endDate').min = start;
  if (!multi || $('endDate').value < start) $('endDate').value = start;
  syncPaper();
  $('formError').hidden = true;
});
$('endDate').addEventListener('change', () => ($('formError').hidden = true));
$('eventForm').addEventListener('submit', saveEvent);
$('deleteEvent').addEventListener('click', () => removeEvent(editingEvent));

Object.entries(CATEGORIES).forEach(([key, c]) => {
  const b = document.createElement('button');
  b.type = 'button';
  b.className = 'choice';
  b.dataset.category = key;
  b.style.setProperty('--category', c.color);
  const dot = document.createElement('i');
  dot.className = 'category-dot';
  dot.setAttribute('aria-hidden', 'true');
  const label = document.createElement('span');
  label.textContent = c.label;
  b.append(dot, label);
  b.addEventListener('click', () => {
    pinned = true;
    $('categoryHint').textContent = 'Your choice takes priority.';
    category = key;
    syncChoices();
  });
  $('categoryChoices').append(b);
});
$('availabilityChoices')
  .querySelectorAll('button')
  .forEach((b) =>
    b.addEventListener('click', () => {
      availabilityPinned = true;
      status = b.dataset.status;
      syncChoices();
    }),
  );

const emptyLabel = ' — add event',
  endpoint = location.pathname.startsWith('/calendar/owner') ? '/calendar/owner/' : '/studio/yearboard/';
let editingEvent,
  requests = [],
  notifications = false;
const summary = (n) =>
  n + ' ' + (n === 1 ? 'event' : 'events') + ' in ' + year + (blockedOnly ? ' · blocked only' : '');
history.replaceState(null, '', '/calendar');
const result = params.get('google');
if (result)
  toast(
    result === 'connected'
      ? 'Google Calendar connected.'
      : result === 'wrong-account'
        ? 'Reconnect with your owner account.'
        : 'Connection incomplete. Please try again.',
  );
function loadView() {
  return api(endpoint + 'events?year=' + year);
}
function updateView(state) {
  config = state.config || { rules: [], labels: {}, version: null };
  $('sortSettings').hidden = !!state.disconnected;
  $('sortSettings').textContent = 'Calendar rules' + (queue().length ? ' · ' + queue().length : '');
  showIncoming(state);
  requests = state.requests;
  notifications = state.notifications;
  $('connect').hidden = !state.disconnected;
  $('disconnect').hidden = !!state.disconnected;
  $('requests').textContent = 'New event requests · ' + requests.length;
  $('requests').hidden = !requests.length;
  showMessage(
    state.disconnected ? 'Connect your primary Google calendar.' : 'Google Calendar · Primary · Chicago time',
  );
  if (modalMode === 'review' && !working) renderReviews();
}
async function connect() {
  $('connect').disabled = true;
  try {
    const { url } = await api(endpoint + 'connect', {});
    location.assign(url);
  } catch (e) {
    showMessage(e.message, true);
    $('connect').disabled = false;
  }
}
$('connect').onclick = connect;
$('disconnect').onclick = async () => {
  if (
    !confirm(
      'Disconnect Google Calendar? This stops availability and requests. Your Google events will stay in place.',
    )
  )
    return;
  try {
    await api(endpoint + 'disconnect', {});
    location.reload();
  } catch (e) {
    toast(e.message);
    await refresh();
  }
};
$('guestView').onclick = () => window.open('/calendar?guest=1', '_blank', 'noopener');
$('logout').onclick = async () => {
  try {
    await api(endpoint + 'logout', {});
    document.body.replaceChildren();
    location.replace(
      '/cdn-cgi/access/logout?returnTo=' + encodeURIComponent(location.origin + '/calendar?guest=1'),
    );
  } catch (e) {
    toast(e.message);
  }
};
$('searchInput').addEventListener('input', renderSearch);
$('closeDay').onclick = closeDialog;
function openNew(date) {
  if (ready) openEditor({ date });
}
function chooseDay(k) {
  if (!ready) {
    if (!$('connect').hidden) connect();
    else toast('Calendar is still loading.');
    return;
  }
  if (visibleEventsFor(k).length) openDay(k);
  else openNew(k);
}
function lock(value) {
  working = value;
  $('dialog').inert = value;
  $('dialog').setAttribute('aria-busy', String(value));
}
function conflict() {
  $('reloadEvent').hidden = false;
  $('reloadEvent').onclick = async () => {
    const day = dayContext || editingEvent?.start;
    closeDialog();
    await refresh();
    if (ready && day) openDay(day);
  };
}
async function saveEvent(ev) {
  ev.preventDefault();
  if (working) return;
  const data = dates(),
    title = $('eventTitle').value.trim();
  if (!multi) data.end = data.start;
  if (allDay) {
    data.startTime = null;
    data.endTime = null;
  }
  if (!title) {
    formError('Enter an event title.');
    $('eventTitle').focus();
    return;
  }
  if (!validDate(data.start) || !validDate(data.end) || data.start > data.end)
    return formError('Check the date range.');
  if (!allDay && (!validTime(data.startTime) || !validTime(data.endTime)))
    return formError('Choose a start and end time.');
  const event = { ...data, allDay, title, notes: $('eventNotes').value, status, category };
  const previous = editingEvent;
  lock(true);
  try {
    await api(endpoint + (previous ? 'edit' : 'create'), {
      event,
      pinCategory: pinned,
      key: requestKey,
      id: previous?.id,
      etag: previous?.etag,
      occurrence: previous?.occurrence,
    });
    lock(false);
    closeDialog();
    jumpTo(event.start, { highlight: true });
    await refresh();
    toast(
      blockedOnly && status === 'open'
        ? 'Saved. The blocked filter hides open events.'
        : 'Saved in Google Calendar.',
    );
  } catch (e) {
    lock(false);
    if (e.status === 409) conflict();
    fail(e);
  }
}
async function removeEvent(e) {
  if (
    working ||
    !e ||
    !confirm(
      'Delete “' +
        e.title +
        '” ' +
        (e.occurrence ? 'for this occurrence only' : 'from every day in its date range') +
        ' in Google Calendar?',
    )
  )
    return;
  lock(true);
  try {
    await api(endpoint + 'delete', { id: e.id, etag: e.etag, occurrence: e.occurrence });
    lock(false);
    closeDialog();
    await refresh();
    toast('Event deleted.');
  } catch (err) {
    lock(false);
    if (err.status === 409) {
      closeDialog();
      await refresh();
    }
    toast(err.message);
  }
}
function textElement(tag, text, cls) {
  const el = document.createElement(tag);
  el.textContent = text;
  if (cls) el.className = cls;
  return el;
}
function renderReviews() {
  const target = $('reviews');
  target.replaceChildren();
  if (!requests.length) target.append(textElement('p', 'No requests waiting.'));
  for (const r of requests) {
    const row = document.createElement('article');
    row.className = 'review';
    const date = new Intl.DateTimeFormat('en-US', {
      dateStyle: 'medium',
      timeStyle: 'short',
      timeZone: r.zone,
    });
    row.append(
      textElement('strong', r.title),
      textElement('span', r.name + ' · ' + r.email),
      textElement(
        'span',
        date.format(new Date(r.start)) + ' – ' + date.format(new Date(r.end)) + ' · ' + r.zone,
      ),
      textElement('span', zoneAt(r.start) + ' – ' + zoneAt(r.end) + ' · Chicago'),
      textElement('span', r.description),
    );
    const info = textElement(
      'span',
      {
        conflict: 'The time is no longer free.',
        checking: 'A previous save needs to be checked.',
        review:
          'A Google event exists but may overlap or have changed. Resolve it in Google Calendar, then acknowledge it here.',
      }[r.status] || '',
      'form-error',
    );
    info.hidden = !info.textContent;
    row.append(info);
    if (!notifications)
      row.append(textElement('small', 'No automatic confirmation email. Contact the requester directly.'));
    const controls = document.createElement('div');
    controls.className = 'review-actions';
    for (const action of r.status === 'review'
      ? ['acknowledge']
      : r.status === 'checking'
        ? ['accept']
        : ['decline', 'accept']) {
      const b = textElement(
        'button',
        action === 'decline'
          ? 'Decline'
          : action === 'acknowledge'
            ? 'Mark reviewed'
            : r.status === 'checking'
              ? 'Check save'
              : 'Accept',
        action === 'decline' ? 'secondary-button' : 'primary-button',
      );
      b.onclick = async () => {
        if (working) return;
        lock(true);
        try {
          await api(endpoint + action, { id: r.id });
          toast(
            action === 'accept'
              ? 'Accepted in Google Calendar.'
              : action === 'decline'
                ? 'Declined.'
                : 'Review complete.',
          );
        } catch (e) {
          toast(e.message);
        } finally {
          lock(false);
          await refresh();
        }
      };
      controls.append(b);
    }
    row.append(controls);
    target.append(row);
  }
}
$('requests').onclick = () => {
  focusBack = $('requests');
  $('dialogTitle').textContent = 'Event requests';
  $('dialogKicker').textContent = 'Pending your review';
  modalVisibility('review');
  renderReviews();
};

let config = { rules: [], labels: {}, version: null },
  availabilityPinned = false,
  pinned = false;
$('eventTitle').addEventListener('input', () => {
  if (editingEvent) return;
  if (!availabilityPinned) status = celebration($('eventTitle').value) ? 'blocked' : 'open';
  if (pinned) return syncChoices();
  const guess = classify($('eventTitle').value, config.rules);
  category = guess.category;
  $('categoryHint').textContent = guess.suggestion
    ? 'Suggested category · ' + CATEGORIES[guess.suggestion].label
    : guess.source === 'review'
      ? ''
      : guess.source === 'rule'
        ? 'From your rule'
        : 'From the event title';
  syncChoices();
});
function queue() {
  return events
    .filter((e) => !e.readOnly && e.source === 'review' && e.end >= today && e.start.startsWith(String(year)))
    .sort((a, b) => a.start.localeCompare(b.start));
}
function actionButton(label, fn, primary = false) {
  const button = textElement('button', label, primary ? 'primary-button' : 'secondary-button');
  button.type = 'button';
  button.onclick = fn;
  return button;
}
function categorySelect(value) {
  const select = document.createElement('select');
  select.className = 'form-input';
  select.setAttribute('aria-label', 'Category');
  for (const [key, c] of Object.entries(CATEGORIES)) select.append(new Option(c.label, key));
  select.value = value;
  return select;
}
$('sortSettings').onclick = () => {
  focusBack = $('sortSettings');
  if (mobile()) closeSidebar();
  $('dialogTitle').textContent = 'Calendar rules';
  $('dialogKicker').textContent = 'Life · ' + year;
  modalVisibility('rules');
  const snapshot = config,
    panel = $('sortPanel');
  panel.replaceChildren();
  const help = (t) => textElement('p', t, 'sort-help');
  const enabled = document.createElement('input');
  enabled.type = 'checkbox';
  enabled.checked = !!snapshot.since;
  const toggle = textElement('label', '', 'sort-toggle');
  toggle.append(enabled, ' Auto-sort new personal events');
  panel.append(
    toggle,
    help(
      'Every five minutes, label new solo events and default to Free unless availability is set. Weddings and bachelor or bachelorette parties default to Busy. Existing events, invitations and recurring events stay unchanged in Google.',
    ),
  );
  const saved = textElement('div', '', 'sort-rules');
  function add(phrase = '', category = 'tasks') {
    const row = textElement('div', '', 'sort-row');
    const input = document.createElement('input');
    input.className = 'form-input';
    input.placeholder = 'Title contains';
    input.setAttribute('aria-label', 'Title contains');
    input.maxLength = 80;
    input.value = phrase;
    const remove = actionButton('×', () => row.remove());
    remove.setAttribute('aria-label', 'Remove rule');
    row.append(input, categorySelect(category), remove);
    saved.append(row);
    return input;
  }
  for (const r of snapshot.rules) add(r.phrase, r.category);
  const error = textElement('p', '', 'form-error');
  error.hidden = true;
  error.setAttribute('role', 'alert');
  const advanced = document.createElement('details');
  advanced.append(textElement('summary', 'Google color mapping'));
  const mapping = document.createElement('textarea');
  mapping.className = 'form-input';
  mapping.rows = 5;
  mapping.setAttribute('aria-label', 'Google label IDs');
  mapping.value = Object.keys(snapshot.labels).length ? JSON.stringify(snapshot.labels, null, 2) : '';
  advanced.append(
    help('Use the five label IDs from Life as JSON. Leave empty for private categories only.'),
    mapping,
  );
  const save = actionButton(
    'Save rules',
    async () => {
      const rules = [...saved.children].map((row) => ({
        phrase: row.children[0].value,
        category: row.children[1].value,
      }));
      lock(true);
      try {
        const labels = JSON.parse(mapping.value.trim() || '{}');
        await api(endpoint + 'rules', { rules, labels, version: snapshot.version, enabled: enabled.checked });
        lock(false);
        closeDialog();
        await refresh();
        toast('Calendar rules saved.');
      } catch (e) {
        lock(false);
        error.textContent = e instanceof SyntaxError ? 'Check the label mapping JSON.' : e.message;
        error.hidden = false;
      }
    },
    true,
  );
  panel.append(
    textElement('h3', 'Title rules'),
    help('The first matching phrase wins. Manual categories and Google colors come first.'),
    saved,
    actionButton('+ Add rule', () => add().focus()),
    advanced,
    error,
    save,
  );
  const upcoming = queue();
  panel.append(
    textElement('h3', 'Review · ' + upcoming.length),
    help(
      'Upcoming events in ' +
        year +
        ' without a clear category. Open an event to confirm a suggestion or choose Other.',
    ),
  );
  for (const e of upcoming) {
    const row = textElement('div', '', 'review');
    row.append(
      textElement('strong', e.title),
      help(eventRange(e)),
      actionButton(e.suggestion ? 'Review · ' + CATEGORIES[e.suggestion].label : 'Choose category', () =>
        openEditor({ event: e }),
      ),
    );
    panel.append(row);
  }
  const repeats = new Map();
  for (const e of events) {
    if (!['google', 'saved'].includes(e.source) || e.category === 'other') continue;
    const phrase = words(e.title).slice(0, 80);
    if (phrase.length < 4 || snapshot.rules.some((r) => words(r.phrase) === phrase)) continue;
    const rec = repeats.get(phrase) || { category: e.category, count: 0 };
    if (rec.category !== e.category) rec.mixed = true;
    rec.count++;
    repeats.set(phrase, rec);
  }
  const suggestions = [...repeats].filter(([, r]) => r.count >= 2 && !r.mixed).slice(0, 5);
  if (suggestions.length) panel.append(textElement('h3', 'Suggested rules'));
  for (const [phrase, r] of suggestions)
    panel.append(
      actionButton(phrase + ' → ' + CATEGORIES[r.category].label, (ev) => {
        ev.currentTarget.disabled = true;
        add(phrase, r.category).focus();
      }),
    );
};

// Incoming is sorted by creation, independent of the board's year and filters.
let latest = [],
  expandedFeed = false,
  savingRow = false;
$('incomingToggle').onclick = () => {
  const body = $('incomingBody');
  body.hidden = !body.hidden;
  $('incomingToggle').setAttribute('aria-expanded', String(!body.hidden));
};
$('incomingMore').onclick = () => {
  expandedFeed = !expandedFeed;
  renderIncoming();
};
function showIncoming(state) {
  $('incoming').hidden = !!state.disconnected;
  const last = state.lastSort;
  const ago = last ? Math.max(0, Math.floor((Date.now() - last.at) / 60000)) : 0;
  const health = $('sortHealth');
  health.textContent = !config.since
    ? 'Auto-sort off'
    : !last || last.at < Date.parse(config.since)
      ? 'Auto-sort · awaiting first check'
      : !last.success
        ? 'Auto-sort · check failed'
        : ago > 15
          ? 'Auto-sort · check overdue'
          : 'Auto-sort · ' + (ago ? ago + ' min ago' : 'just checked');
  health.classList.toggle('late', !!config.since && !!last && (!last.success || ago > 15));
  if (savingRow) return;
  const recent =
    state.recent ??
    (state.events || [])
      .filter((e) => !e.occurrence && Date.parse(e.created) >= Date.now() - 30 * 86400000)
      .sort((a, b) => Date.parse(b.created) - Date.parse(a.created));
  $('incomingWindow').textContent = state.recent
    ? 'Added in the last 30 days'
    : 'Last 30 days · loaded dates only';
  const changed = JSON.stringify(latest) !== JSON.stringify(recent);
  latest = recent;
  if (changed || !$('incomingRows').childElementCount) renderIncoming();
}
function renderIncoming() {
  const list = $('incomingRows'),
    more = $('incomingMore');
  list.replaceChildren();
  $('incomingCount').textContent = latest?.length ?? '';
  more.hidden = !(latest?.length > 3);
  more.textContent = expandedFeed ? 'Show less' : 'Show all ' + latest?.length;
  if (!latest?.length) {
    list.append(textElement('p', latest ? 'No new events.' : 'Recent events unavailable.', 'sort-help'));
    return;
  }
  for (const e of expandedFeed ? latest : latest.slice(0, 3)) {
    const card = textElement('article', '', 'incoming-card');
    const created = new Date(e.created);
    const added = created.toLocaleDateString('en-US', {
      timeZone: DEFAULT_ZONE,
      month: 'short',
      day: 'numeric',
    });
    const date = shortDate.format(fromKey(e.start)) + (e.startTime ? ' · ' + clock(e.startTime) : '');
    const origin = textElement('div', e.origin + ' · Added ' + added, 'incoming-caption');
    origin.title = created.toLocaleString('en-US', { timeZone: DEFAULT_ZONE });
    const title = textElement('strong', e.title);
    title.title = e.title;
    card.append(origin, title, textElement('div', date, 'incoming-date'));
    const row = textElement('div', '', 'incoming-actions');
    row.style.setProperty('--tone', CATEGORIES[e.category].color);
    const select = categorySelect(e.category);
    select.setAttribute('aria-label', 'Category for ' + e.title);
    const toggle = textElement('button', e.status === 'blocked' ? 'Blocked' : 'Open');
    toggle.type = 'button';
    toggle.setAttribute('aria-pressed', String(e.status === 'blocked'));
    toggle.setAttribute('aria-label', (e.status === 'blocked' ? 'Make open · ' : 'Block time · ') + e.title);
    row.append(select, toggle);
    card.append(row);
    if (e.readOnly) {
      select.disabled = toggle.disabled = true;
      card.append(
        textElement(
          'small',
          e.series ? 'Series · Manage in Google' : 'Manage in Google Calendar',
          'incoming-caption',
        ),
      );
    } else {
      select.onchange = () => saveIncoming(e, 'category', select.value);
      toggle.onclick = () => saveIncoming(e, 'status', e.status === 'blocked' ? 'open' : 'blocked');
    }
    list.append(card);
  }
}
async function saveIncoming(e, field, value) {
  if (savingRow || !ready) return;
  savingRow = true;
  const list = $('incomingRows');
  list.inert = true;
  list.setAttribute('aria-busy', 'true');
  let message;
  try {
    await api(endpoint + 'quick', { id: e.id, etag: e.etag, field, value });
    message = 'Saved in Google Calendar.';
  } catch (error) {
    message = error.message;
  } finally {
    savingRow = false;
    await refresh();
    list.inert = false;
    list.removeAttribute('aria-busy');
    renderIncoming();
    toast(message);
  }
}
