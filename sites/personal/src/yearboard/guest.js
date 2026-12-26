const emptyLabel = ' — request time',
  CATEGORIES = { busy: { color: '#374c40' } };
const summary = () => 'Availability · Chicago time';
const visitorZone = Intl.DateTimeFormat().resolvedOptions().timeZone || DEFAULT_ZONE;
const zones = new Set([visitorZone, DEFAULT_ZONE, 'UTC', ...(Intl.supportedValuesOf?.('timeZone') || [])]);
for (const zone of zones) $('zone').append(new Option(zone.replaceAll('_', ' '), zone));
$('zone').onchange = resetFolds;
$('loginBtn').onclick = () => location.assign('/calendar/login');
$('done').onclick = closeDialog;
function renderSearch() {}
async function loadView() {
  const data = await api('/calendar/availability?year=' + year);
  return data.outside
    ? data
    : {
        events: data.busy.map((item, id) => {
          const start = zoneAt(item.start),
            end = zoneAt(item.end);
          return {
            id,
            start: start.slice(0, 10),
            end: end.slice(0, 10),
            startTime: start.slice(11),
            endTime: end.slice(11),
            timeZone: DEFAULT_ZONE,
            title: 'Busy',
            category: 'busy',
            status: 'blocked',
            notes: '',
            allDay: false,
          };
        }),
      };
}
function updateView(state) {
  showMessage(
    state.outside
      ? 'Availability is shown for the next 12 months.'
      : 'Zane’s availability · Chicago time · Next 12 months',
  );
  if (!$('dialogBackdrop').hidden && !$('requestForm').hidden) showBusy($('startDate').value);
}
function showBusy(k) {
  $('dayList').replaceChildren();
  const heading = document.createElement('div');
  heading.className = 'field-label';
  heading.textContent = fullDate.format(fromKey(k)) + ' · Chicago time';
  $('dayList').append(heading);
  for (const e of visibleEventsFor(k)) {
    const note = document.createElement('span');
    note.className = 'busy-time';
    note.textContent = 'Busy · ' + eventRange(e);
    $('dayList').append(note);
  }
}
function chooseDay(k) {
  if (!ready) {
    toast('Check availability before requesting a time.');
    return;
  }
  requestKey = crypto.randomUUID();
  resetFolds();
  $('dialogTitle').textContent = 'Schedule time with Zane';
  $('dialogKicker').textContent = 'Request a time';
  $('requestForm').reset();
  $('zone').value = visitorZone;
  $('startDate').value = $('endDate').min = $('endDate').value = k;
  $('startDate').min = addDays(today, -1);
  $('formError').hidden = $('confirmation').hidden = true;
  $('requestForm').hidden = $('dayList').hidden = false;
  showBusy(k);
  openPanel();
}
function openNew(k) {
  chooseDay(k < today ? today : k);
}
$('startDate').onchange = () => {
  const k = $('startDate').value;
  if (!validDate(k)) return;
  $('endDate').min = k;
  if ($('endDate').value < k) $('endDate').value = k;
  showBusy(k);
};
$('requestForm').onsubmit = async (ev) => {
  ev.preventDefault();
  if (working) return;
  working = true;
  $('submit').disabled = true;
  const fields = Object.fromEntries(
    ['name', 'email', 'title', 'description', 'zone', 'website'].map((k) => [k, $(k).value]),
  );
  try {
    await api('/calendar/request', { ...fields, ...dates(), key: requestKey });
    $('dayList').hidden = $('requestForm').hidden = true;
    $('confirmation').hidden = false;
    $('dialogTitle').textContent = 'Request sent';
    $('dialogKicker').textContent = 'Pending review';
    $('done').focus();
  } catch (e) {
    fail(e);
    if (e.status === 409) refresh();
  } finally {
    working = false;
    $('submit').disabled = false;
  }
};
