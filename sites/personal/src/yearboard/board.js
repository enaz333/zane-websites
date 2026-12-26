(() => {
  'use strict';
  const $ = (id) => document.getElementById(id),
    app = $('app'),
    root = document.documentElement,
    grid = $('calendarGrid'),
    scroll = $('boardScroll'),
    inner = $('boardInner'),
    weekdays = $('weekdays');
  const MONTHS = [
    'January',
    'February',
    'March',
    'April',
    'May',
    'June',
    'July',
    'August',
    'September',
    'October',
    'November',
    'December',
  ];
  const COLORS = [
    '#8eb2d4',
    '#b4a8da',
    '#dca6b9',
    '#e8b789',
    '#ddd07d',
    '#a9c98f',
    '#80bda7',
    '#8bbdcc',
    '#bdb5d8',
    '#d9ac85',
    '#b7c0a1',
    '#a4b8d0',
  ];
  const WEEKDAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];

  const DEFAULT_ZONE = 'America/Chicago',
    MIN_DATE = '1900-01-01',
    MAX_DATE = '2100-12-31';
  const display = new Intl.DateTimeFormat('sv-SE', {
    timeZone: DEFAULT_ZONE,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  });
  const localToday = () => display.format(new Date()).slice(0, 10);
  const zoneAt = (instant) => display.format(new Date(instant));
  const $status = $('syncStatus'),
    params = new URLSearchParams(location.search);
  let events = [],
    sidebarCollapsed = false,
    ready = false,
    working = false,
    attempt = 0,
    sequence = 0,
    poll,
    requestKey;
  const utc = (y, m, d) => new Date(Date.UTC(y, m, d)),
    fromKey = (k) => new Date(k + 'T00:00:00Z'),
    keyOf = (d) => d.toISOString().slice(0, 10);
  const addDays = (k, n) => {
    const d = fromKey(k);
    d.setUTCDate(d.getUTCDate() + n);
    return keyOf(d);
  };
  const validDate = (k) =>
    typeof k === 'string' &&
    /^\d{4}-\d{2}-\d{2}$/.test(k) &&
    k >= MIN_DATE &&
    k <= MAX_DATE &&
    !Number.isNaN(fromKey(k).valueOf()) &&
    keyOf(fromKey(k)) === k;
  let today = localToday();
  const fullDate = new Intl.DateTimeFormat('en-US', {
    weekday: 'long',
    month: 'long',
    day: 'numeric',
    year: 'numeric',
    timeZone: 'UTC',
  });
  const shortDate = new Intl.DateTimeFormat('en-US', {
      month: 'short',
      day: 'numeric',
      year: 'numeric',
      timeZone: 'UTC',
    }),
    dayOnly = new Intl.DateTimeFormat('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' });
  const validTime = (t) => typeof t === 'string' && /^(?:[01]\d|2[0-3]):[0-5]\d$/.test(t);
  const clock = (t) => {
    const [h, m] = t.split(':').map(Number);
    return (h % 12 || 12) + (m ? ':' + String(m).padStart(2, '0') : '') + (h < 12 ? 'am' : 'pm');
  };
  const lastOccupiedDay = (e) => (!e.allDay && e.endTime === '00:00' ? addDays(e.end, -1) : e.end);
  const timeOnDate = (e, k) =>
    e.allDay
      ? ''
      : e.start === e.end
        ? clock(e.startTime) + '–' + clock(e.endTime)
        : k === e.start
          ? clock(e.startTime) + ' onward'
          : k === e.end
            ? 'Until ' + clock(e.endTime)
            : '';
  let year = Number(today.slice(0, 4)),
    zoom = 66,
    blockedOnly = false,
    activeMonth = Number(today.slice(5, 7)) - 1;
  let selectedDate = null,
    editingId = null,
    dayContext = null,
    modalMode = null,
    category = 'other',
    status = 'open',
    multi = false,
    allDay = true,
    timeZone = DEFAULT_ZONE,
    focusBack = null,
    toastTimer = 0;
  let cellMap = new Map(),
    eventIndex = new Map(),
    currentRow = -1,
    rowCount = 53,
    rowSize = { h: 100, g: 8 },
    scrollFrame = false,
    resizeFrame = false,
    lastW = 0,
    lastH = 0;
  const mobile = () => matchMedia('(max-width:700px)').matches;
  function toast(msg) {
    $('toast').textContent = msg;
    $('toast').hidden = false;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => ($('toast').hidden = true), 2800);
  }
  function eventRange(e) {
    if (!e.allDay) {
      if (e.start === e.end)
        return (
          shortDate.format(fromKey(e.start)) +
          ' · ' +
          clock(e.startTime) +
          '–' +
          clock(e.endTime) +
          ' · ' +
          e.timeZone
        );
      return (
        shortDate.format(fromKey(e.start)) +
        ' ' +
        clock(e.startTime) +
        ' – ' +
        shortDate.format(fromKey(e.end)) +
        ' ' +
        clock(e.endTime) +
        ' · ' +
        e.timeZone
      );
    }
    if (e.start === e.end) return shortDate.format(fromKey(e.start));
    if (e.start.slice(0, 4) === e.end.slice(0, 4))
      return dayOnly.format(fromKey(e.start)) + ' – ' + shortDate.format(fromKey(e.end));
    return shortDate.format(fromKey(e.start)) + ' – ' + shortDate.format(fromKey(e.end));
  }
  function visibleEventsFor(k) {
    const items = eventIndex.get(k) || [];
    return blockedOnly ? items.filter((e) => e.status === 'blocked') : items;
  }
  function buildIndex() {
    eventIndex = new Map();
    const yrStart = year + '-01-01',
      yrEnd = year < 2100 ? year + 1 + '-05-31' : year + '-12-31';
    for (const e of events) {
      const a = e.start < yrStart ? yrStart : e.start,
        last = lastOccupiedDay(e),
        b = last > yrEnd ? yrEnd : last;
      if (a > b) continue;
      for (let k = a; k <= b; k = addDays(k, 1)) {
        if (!eventIndex.has(k)) eventIndex.set(k, []);
        eventIndex.get(k).push(e);
      }
    }
    eventIndex.forEach((list) =>
      list.sort(
        (a, b) =>
          (b.status === 'blocked') - (a.status === 'blocked') ||
          a.start.localeCompare(b.start) ||
          (a.startTime || '').localeCompare(b.startTime || '') ||
          a.title.localeCompare(b.title),
      ),
    );
  }
  function monthButtons() {
    const list = $('monthList');
    if (!list.children.length)
      MONTHS.forEach((m, i) => {
        const b = document.createElement('button');
        b.type = 'button';
        b.className = 'month-link';
        b.style.setProperty('--month', COLORS[i]);
        b.dataset.month = i;
        const sw = document.createElement('i');
        sw.className = 'swatch';
        sw.setAttribute('aria-hidden', 'true');
        const label = document.createElement('span');
        label.className = 'month-text';
        label.textContent = m;
        const c = document.createElement('span');
        c.className = 'month-count';
        b.append(sw, label, c);
        b.addEventListener('click', () => {
          jumpToMonth(i);
          if (mobile()) closeSidebar();
        });
        list.append(b);
      });
    const seen = Array.from({ length: 12 }, () => new Set());
    let total = new Set();
    eventIndex.forEach((list, k) => {
      if (!k.startsWith(String(year))) return;
      const month = Number(k.slice(5, 7)) - 1;
      for (const e of list)
        if (!blockedOnly || e.status === 'blocked') {
          seen[month].add(e.id);
          total.add(e.id);
        }
    });
    for (let i = 0; i < 12; i++) {
      const b = list.children[i];
      b.classList.toggle('active', i === activeMonth);
      b.setAttribute('aria-current', i === activeMonth ? 'true' : 'false');
      b.querySelector('.month-count').textContent = seen[i].size || '';
    }
    $('eventSummary').textContent = summary(total.size);
  }
  function refreshCell(key, button) {
    const es = visibleEventsFor(key),
      all = eventIndex.get(key) || [];
    button.classList.toggle(
      'blocked-event',
      es.some((e) => e.status === 'blocked'),
    );
    button.classList.toggle('open-event', es.length > 0 && !es.some((e) => e.status === 'blocked'));
    button.classList.toggle('today', key === today);
    button.classList.toggle('selected', key === selectedDate);
    button.classList.toggle('has-more', es.length > 1);
    button.setAttribute(
      'aria-label',
      fullDate.format(fromKey(key)) +
        (es.length
          ? ' — ' + es.map((e) => e.title + ' (' + e.status + ')').join('; ')
          : all.length
            ? ' — open events hidden'
            : emptyLabel),
    );
    const target = button.querySelector('.day-events');
    target.replaceChildren();
    for (const e of es.slice(0, 2)) {
      const wrap = document.createElement('div');
      wrap.className = 'event-preview';
      wrap.style.setProperty('--category', CATEGORIES[e.category].color);
      const dot = document.createElement('i');
      dot.className = 'category-dot';
      dot.setAttribute('aria-hidden', 'true');
      const title = document.createElement('span');
      title.className = 'preview-title';
      const time = timeOnDate(e, key);
      if (time) {
        const stamp = document.createElement('span');
        stamp.className = 'preview-time';
        stamp.textContent = time;
        title.append(stamp);
      }
      title.append(e.title);
      const body = document.createElement('span');
      body.className = 'preview-body';
      body.textContent = e.notes;
      wrap.append(dot, title);
      if (e.notes) wrap.append(body);
      target.append(wrap);
    }
    const count = button.querySelector('.event-count');
    count.textContent = es.length > 1 ? '+' + (es.length - 1) : '';
    count.dataset.extra = es.length > 2 ? '+' + (es.length - 2) : '';
  }
  function makeDay(d, col) {
    const k = keyOf(d),
      m = d.getUTCMonth(),
      n = d.getUTCDate(),
      b = document.createElement('button');
    b.type = 'button';
    b.className = 'day' + (col > 4 ? ' weekend' : '');
    b.dataset.date = k;
    b.style.setProperty('--month', COLORS[m]);
    const header = document.createElement('div');
    header.className = 'date-header';
    const number = document.createElement('span');
    number.className = 'date-num';
    number.textContent = n;
    header.append(number);
    if (n === 1 || (n <= 7 && (col === 0 || col === 6))) {
      const label = document.createElement('span');
      label.className = 'month-label' + (n !== 1 ? ' edge-label' : '');
      const desktop = document.createElement('span');
      desktop.className = 'month-desktop';
      desktop.textContent = MONTHS[m].slice(0, 3);
      const compact = document.createElement('span');
      compact.className = 'month-mobile';
      compact.textContent = MONTHS[m].slice(0, 3);
      label.append(desktop, compact);
      header.append(label);
    }
    const content = document.createElement('div');
    content.className = 'day-events';
    const count = document.createElement('span');
    count.className = 'event-count';
    count.setAttribute('aria-hidden', 'true');
    b.append(header, content, count);
    refreshCell(k, b);
    b.addEventListener('click', () => {
      focusBack = b;
      selectedDate = k;
      refreshSelection();
      chooseDay(k);
    });
    cellMap.set(k, b);
    return b;
  }
  function railCell(dates) {
    const first = dates.find((d) => d.getUTCDate() === 1),
      b = document.createElement('div');
    b.className = 'month-rail-cell' + (first ? ' month-begin' : '');
    b.setAttribute('aria-hidden', 'true');
    if (first) {
      const m = first.getUTCMonth(),
        label = document.createElement('div');
      label.className = 'rail-month-label';
      label.style.setProperty('--month', COLORS[m]);
      const full = document.createElement('span');
      full.className = 'rail-title';
      full.textContent = MONTHS[m] + (m === 0 && first.getUTCFullYear() !== year ? ' ' + (year + 1) : '');
      const mini = document.createElement('span');
      mini.className = 'rail-short';
      mini.textContent =
        MONTHS[m].slice(0, 3) +
        (m === 0 && first.getUTCFullYear() !== year ? ' ’' + String(year + 1).slice(2) : '');
      label.append(full, mini);
      b.append(label);
    }
    return b;
  }
  function updateMonthRail() {
    const cells = [...grid.querySelectorAll('.month-begin')],
      headerBottom = weekdays.getBoundingClientRect().bottom,
      line = mobile() && grid.querySelector('.week-divider')?.getBoundingClientRect(),
      top = line && Math.abs(line.top - headerBottom) < 9 ? line.bottom + 7 : headerBottom,
      bottom = grid.getBoundingClientRect().bottom;
    const positions = cells.map((c) => c.getBoundingClientRect().top);
    cells.forEach((c, i) => {
      const label = c.firstElementChild,
        natural = positions[i],
        limit = (positions[i + 1] ?? bottom) - natural - label.offsetHeight - 2;
      const shift = Math.max(0, Math.min(top - natural, limit));
      label.style.transform = 'translateY(' + shift + 'px)';
    });
  }
  function renderYear({ resetScroll = true } = {}) {
    buildIndex();
    const start = utc(year, 0, 1),
      n = (utc(year + 1, 0, 1) - start) / 86400000,
      offset = (start.getUTCDay() + 6) % 7;
    rowCount = Math.ceil((n + offset) / 7);
    $('yearSelect').value = year;
    $('boardTitle').textContent = year;
    $('boardSubtitle').textContent = n + ' days · ' + rowCount + ' weeks';
    $('nextYearBtn').textContent = 'Continue to ' + (year + 1);
    const frag = document.createDocumentFragment();
    cellMap.clear();
    currentRow = -1;
    const days = zoom > 0 && year < 2100 ? (utc(year + 1, 5, 1) - start) / 86400000 : n;
    for (let r = 0; r < Math.ceil((days + offset) / 7); r++) {
      const monday = keyOf(utc(year, 0, r * 7 - offset + 1));
      if (today >= monday && today < addDays(monday, 7)) {
        currentRow = r;
        const divider = document.createElement('div');
        divider.className = 'week-divider';
        divider.setAttribute('role', 'separator');
        divider.setAttribute('aria-label', 'Current week');
        frag.append(divider);
      }
      const dates = [];
      for (let col = 0; col < 7; col++) {
        const i = r * 7 + col;
        if (i < offset || i >= offset + days) {
          const e = document.createElement('div');
          e.className = 'day-empty';
          e.setAttribute('aria-hidden', 'true');
          frag.append(e);
        } else {
          const d = utc(year, 0, i - offset + 1);
          dates.push(d);
          const button = makeDay(d, col);
          button.dataset.row = r;
          button.dataset.col = col;
          frag.append(button);
        }
      }
      frag.append(railCell(dates));
    }
    grid.style.gridTemplateRows =
      currentRow < 0 ? '' : (currentRow ? 'repeat(' + currentRow + ', var(--cell-h)) ' : '') + '10px';
    grid.replaceChildren(frag);
    monthButtons();
    renderSearch();
    applyZoom({ anchor: false });
    if (resetScroll) scroll.scrollTop = 0;
  }
  function refreshEvents() {
    buildIndex();
    cellMap.forEach((b, k) => refreshCell(k, b));
    monthButtons();
    renderSearch();
  }
  function refreshSelection() {
    cellMap.forEach((b, k) => b.classList.toggle('selected', k === selectedDate));
  }
  function populateControls() {
    for (let y = 1900; y <= 2100; y++) {
      const el = document.createElement('option');
      el.textContent = y;
      el.value = y;
      $('yearSelect').append(el);
    }
    WEEKDAYS.forEach((d, i) => {
      const el = document.createElement('span');
      if (i > 4) el.className = 'weekend';
      const a = document.createElement('span');
      a.className = 'weekday-wide';
      a.textContent = d.slice(0, 3);
      const b = document.createElement('span');
      b.className = 'weekday-short';
      b.textContent = d.slice(0, 2);
      el.append(a, b);
      weekdays.append(el);
    });
    const rail = document.createElement('span');
    rail.className = 'rail-header';
    rail.textContent = '';
    weekdays.append(rail);
  }
  function syncSidebar() {
    app.classList.toggle('sidebar-collapsed', sidebarCollapsed && !mobile());
    if (!mobile()) {
      app.classList.remove('sidebar-mobile-open');
      $('sidebarOverlay').hidden = true;
      $('sidebarToggle').setAttribute('aria-expanded', String(!sidebarCollapsed));
    } else
      $('sidebarToggle').setAttribute('aria-expanded', String(app.classList.contains('sidebar-mobile-open')));
  }
  function closeSidebar() {
    app.classList.remove('sidebar-mobile-open');
    $('sidebarOverlay').hidden = true;
    $('sidebarToggle').setAttribute('aria-expanded', 'false');
  }
  function toggleSidebar() {
    if (mobile()) {
      const open = !app.classList.contains('sidebar-mobile-open');
      app.classList.toggle('sidebar-mobile-open', open);
      $('sidebarOverlay').hidden = !open;
      $('sidebarToggle').setAttribute('aria-expanded', String(open));
    } else {
      sidebarCollapsed = !sidebarCollapsed;
      syncSidebar();
      requestAnimationFrame(() => applyZoom({ anchor: true }));
    }
  }
  // The separator occupies a short extra grid row before this week.
  function rowOffset(row) {
    return row * (rowSize.h + rowSize.g) + (currentRow >= 0 && row > currentRow ? 10 + rowSize.g : 0);
  }
  function viewportRow() {
    const y = scroll.scrollTop + weekdays.offsetHeight - grid.offsetTop;
    const step = rowSize.h + rowSize.g;
    const extra = currentRow < 0 ? 0 : Math.min(10 + rowSize.g, Math.max(0, y - currentRow * step));
    return Math.max(0, (y - extra) / step);
  }
  function applyZoom({ anchor = true } = {}) {
    const z = zoom / 100,
      stickyHeight = weekdays.offsetHeight;
    const atTop = scroll.scrollTop < 2;
    const anchorRow = Math.round(viewportRow() * 100) / 100;
    const gap = mobile() ? Math.round(1 + 2 * z) : Math.round(1 + 7 * Math.pow(z, 1.1));
    root.style.setProperty('--gap', gap + 'px');
    root.style.setProperty('--radius', Math.round(2 + 3 * z) + 'px');
    const columns = grid.getBoundingClientRect().width;
    const rail =
      parseFloat(getComputedStyle(grid).gridTemplateColumns.split(' ').at(-1)) ||
      parseFloat(getComputedStyle(root).getPropertyValue('--month-rail')) ||
      80;
    const square = Math.max(20, (columns - (mobile() ? 6 * gap : rail + 7 * gap)) / 7);
    const bottomPadding = parseFloat(getComputedStyle(inner).paddingBottom) || 0;
    const fit = Math.max(
      11.5,
      Math.min(
        20,
        Math.floor(
          ((scroll.clientHeight -
            $('boardIntro').offsetHeight -
            weekdays.offsetHeight -
            bottomPadding -
            (rowCount - 1)) /
            rowCount) *
            2,
        ) / 2,
      ),
    );
    const naturalHeight = z === 0 ? fit : fit + (Math.max(fit, square) - fit) * Math.pow(z, 1.26);
    const target = Math.max(square, (scroll.clientHeight - stickyHeight - 10 - 2 * gap) / 2);
    const h = mobile() ? naturalHeight + (target - square) * Math.pow(z, 6) : naturalHeight;
    grid.classList.toggle('expanded', mobile() && h >= 126);
    rowSize = { h, g: gap };
    root.style.setProperty('--cell-h', h + 'px');
    const railCells = [...grid.querySelectorAll('.month-begin')];
    const tops = mobile() ? railCells.map((c) => c.previousElementSibling.offsetTop) : [];
    railCells.forEach((c, i) => (c.style.top = tops.length ? tops[i] + 'px' : ''));
    let level = 'overview';
    if (z >= 0.86) level = 'sticky';
    else if (h >= 42 || z >= 0.58) level = 'notes';
    else if (h >= 22 || z >= 0.35) level = 'compact';
    grid.dataset.level = level;
    $('zoomLabel').textContent = zoom + '%';
    $('zoom').value = zoom;
    $('zoom').setAttribute('aria-valuetext', level + ', ' + zoom + ' percent');
    document
      .querySelectorAll('[data-zoom]')
      .forEach((b) => b.classList.toggle('active', Number(b.dataset.zoom) === zoom));
    $('yearContinuation').hidden = zoom === 0 || year === 2100;
    $('scrollPad').style.height =
      zoom === 0 || year < 2100
        ? '0px'
        : Math.max(
            0,
            scroll.clientHeight -
              weekdays.offsetHeight -
              h -
              bottomPadding -
              $('yearContinuation').offsetHeight,
          ) + 'px';
    if (anchor) {
      if (atTop) scroll.scrollTop = 0;
      else scroll.scrollTop = Math.max(0, grid.offsetTop - weekdays.offsetHeight + rowOffset(anchorRow));
    }
    requestAnimationFrame(updateMonthRail);
  }
  function setZoom(value) {
    const previous = zoom;
    zoom = Math.max(0, Math.min(100, Math.round(Number(value))));
    if ((previous === 0) !== (zoom === 0)) renderYear();
    applyZoom({ anchor: true });
    if (!zoom) scroll.scrollTop = 0;
  }
  function setYear(y) {
    if (!Number.isInteger(y) || y < 1900 || y > 2100 || y === year) return;
    year = y;
    activeMonth = 0;
    selectedDate = null;
    events = [];
    ready = false;
    $('newEventBtn').disabled = true;
    renderYear();
    refresh();
  }
  function defaultEventDate() {
    const row = Math.max(0, Math.floor(viewportRow() + 0.15));
    const current = cellMap.get(today);
    if (current && Number(current.dataset.row) === row) return today;
    const first = [...cellMap.entries()].find(([k, b]) => Number(b.dataset.row) === row);
    return first?.[0] || keyOf(utc(year, Math.max(0, activeMonth), 1));
  }
  function jumpTo(k, { instant = false, highlight = false } = {}) {
    if (!validDate(k)) return;
    if (Number(k.slice(0, 4)) !== year) setYear(Number(k.slice(0, 4)));
    const b = cellMap.get(k);
    if (!b) return;
    const top = grid.offsetTop + rowOffset(Number(b.dataset.row)) - weekdays.offsetHeight;
    scroll.scrollTo({
      top: Math.max(0, top),
      behavior: instant || matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth',
    });
    activeMonth = Number(k.slice(5, 7)) - 1;
    monthButtons();
    if (highlight) {
      b.classList.add('selected');
      setTimeout(() => {
        if (selectedDate !== k) b.classList.remove('selected');
      }, 1200);
    }
  }
  function jumpToMonth(m) {
    jumpTo(keyOf(utc(year, m, 1)));
  }
  function scrollHandler() {
    if (scrollFrame) return;
    scrollFrame = true;
    requestAnimationFrame(() => {
      scrollFrame = false;
      const row = Math.max(0, Math.floor(viewportRow() + 0.15));
      const offset = (utc(year, 0, 1).getUTCDay() + 6) % 7;
      const d = utc(year, 0, Math.max(1, row * 7 - offset + 1));
      const m = d.getUTCFullYear() === year ? d.getUTCMonth() : -1;
      if (m !== activeMonth) {
        activeMonth = m;
        monthButtons();
      }
      updateMonthRail();
    });
  }
  function closeDialog() {
    if (working) return;
    app.inert = false;
    modalMode = null;
    selectedDate = null;
    refreshSelection();
    $('dialogBackdrop').hidden = true;
    focusBack?.focus({ preventScroll: true });
    focusBack = null;
    editingId = null;
    dayContext = null;
  }
  function formError(message) {
    $('formError').textContent = message;
    $('formError').hidden = false;
  }
  $('yearSelect').addEventListener('change', (e) => setYear(Number(e.target.value)));
  $('nextYearBtn').addEventListener('click', () => setYear(year + 1));
  $('todayBtn').addEventListener('click', () => {
    setZoom(66);
    jumpTo(today, { highlight: true });
  });
  $('zoom').addEventListener('input', (e) => setZoom(e.target.value));
  document
    .querySelectorAll('[data-zoom]')
    .forEach((b) => b.addEventListener('click', () => setZoom(b.dataset.zoom)));
  $('sidebarToggle').addEventListener('click', toggleSidebar);
  $('sidebarOverlay').addEventListener('click', closeSidebar);
  $('closeSidebar').addEventListener('click', closeSidebar);
  $('closeDialog').addEventListener('click', closeDialog);
  $('dialogBackdrop').addEventListener('click', (e) => {
    if (e.target === $('dialogBackdrop')) closeDialog();
  });
  scroll.addEventListener('scroll', scrollHandler, { passive: true });
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
      if (!$('dialogBackdrop').hidden) closeDialog();
      else if (app.classList.contains('sidebar-mobile-open')) closeSidebar();
      return;
    }
    if (e.key === 'Tab' && !$('dialogBackdrop').hidden) {
      const focusable = [
        ...$('dialog').querySelectorAll('button:not(:disabled),input,textarea,select'),
      ].filter((el) => el.getClientRects().length);
      const first = focusable[0],
        last = focusable.at(-1);
      if (e.shiftKey && document.activeElement === first) {
        e.preventDefault();
        last?.focus();
      } else if (!e.shiftKey && document.activeElement === last) {
        e.preventDefault();
        first?.focus();
      }
    }
  });
  const ro = new ResizeObserver(() => {
    const w = scroll.clientWidth,
      h = scroll.clientHeight;
    if ((w !== lastW || h !== lastH) && !resizeFrame) {
      lastW = w;
      lastH = h;
      resizeFrame = true;
      requestAnimationFrame(() => {
        resizeFrame = false;
        syncSidebar();
        applyZoom({ anchor: true });
      });
    }
  });

  async function api(path, body) {
    const res = await fetch(path, {
      cache: 'no-store',
      redirect: 'manual',
      ...(body
        ? {
            method: 'POST',
            headers: { 'X-Yearboard': '1', 'Content-Type': 'application/json' },
            body: JSON.stringify(body),
          }
        : {}),
    });
    if (!params.has('guest') && (res.type === 'opaqueredirect' || res.status === 403 || res.status === 401)) {
      location.replace('/calendar?guest=1');
      throw Error('Session ended.');
    }
    if (!res.headers.get('content-type')?.includes('application/json'))
      throw Error('Calendar unavailable. Please retry.');
    const data = await res.json();
    if (!res.ok) throw Object.assign(Error(data.error || 'Please try again.'), { status: res.status });
    return data;
  }
  function showMessage(text, error = false) {
    $status.textContent = text;
    $('retry').hidden = !error;
    $('infoBar').classList.toggle('notice', error);
  }
  function openPanel() {
    app.inert = true;
    $('dialogBackdrop').hidden = false;
    $('dialog').scrollTop = 0;
    $('closeDialog').focus({ preventScroll: true });
  }
  function dates() {
    return {
      start: $('startDate').value,
      end: $('endDate').value,
      startTime: $('startTime').value,
      endTime: $('endTime').value,
      startFold: $('startFold').value,
      endFold: $('endFold').value,
    };
  }
  function resetFolds() {
    $('folds').hidden = true;
    $('startFold').value = '';
    $('endFold').value = '';
  }
  for (const name of ['startDate', 'endDate', 'startTime', 'endTime'])
    $(name).addEventListener('input', resetFolds);
  function fail(err) {
    if (err.message.includes('occurs twice')) $('folds').hidden = false;
    formError(err.message);
    $('formError').scrollIntoView({ block: 'center' });
  }
  async function refresh() {
    const seq = ++sequence;
    clearTimeout(poll);
    if (localToday() !== today) {
      today = localToday();
      renderYear({ resetScroll: false });
    }
    try {
      const state = await loadView();
      if (seq !== sequence) return;
      events = state.events || [];
      ready = !!state.events;
      updateView(state);
      attempt = 0;
    } catch (error) {
      if (seq !== sequence) return;
      events = [];
      if ($('incoming')) $('incoming').hidden = true;
      ready = false;
      attempt++;
      showMessage(error.message, true);
    }
    $('newEventBtn').disabled = !ready;
    refreshEvents();
    poll = setTimeout(
      () => {
        if (!document.hidden) refresh();
      },
      Math.min(300000, 60000 * 2 ** attempt),
    );
  }
  $('retry').onclick = refresh;
  $('newEventBtn').onclick = () => {
    focusBack = $('newEventBtn');
    openNew(selectedDate || defaultEventDate());
  };
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden) refresh();
  });
  window.addEventListener('focus', () => {
    if (!document.hidden) refresh();
  });
  window.addEventListener('pageshow', (e) => {
    if (e.persisted) location.reload();
  });
  // VIEW ACTIONS
  populateControls();
  syncSidebar();
  renderYear();
  refresh();
  ro.observe(scroll);
  requestAnimationFrame(() => {
    applyZoom({ anchor: false });
    jumpTo(today, { instant: true });
    updateMonthRail();
    lastW = scroll.clientWidth;
    lastH = scroll.clientHeight;
  });
})();
