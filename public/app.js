import { journey } from '/domain.js';
import { t, setLang, getLang } from './i18n.js';
import * as ui from './ui.js';
const $ = (id) => document.getElementById(id);
const root = $('app');
let token = '',
  role = '',
  dataset = 'demo',
  eventId = '',
  events = [],
  data = null,
  factors = {},
  etag = '',
  page = 'overview',
  screen = 'welcome';
let busy = false,
  polling = false,
  dirty = false,
  generation = 0,
  editor = null,
  eventSearch = '',
  eventFilter = '',
  recordSearch = '',
  recordFilter = '',
  recordPage = 0;
let refreshSeq = 0,
  renderedRevision = -1;
let lastSync = null,
  offline = false,
  noticeText = '',
  noticeKind = '';
const pending = new Map();
const readPref = (key, fallback) => {
  try {
    return localStorage.getItem(key) || fallback;
  } catch {
    return fallback;
  }
};
const savePref = (key, val) => {
  try {
    localStorage.setItem(key, val);
  } catch {}
};
let theme = readPref('crowdx-theme', 'system');
if (!['light', 'dark', 'system'].includes(theme)) theme = 'system';
setLang(readPref('crowdx-language', 'en'));
const media = matchMedia('(prefers-color-scheme: dark)');
function applyTheme() {
  document.documentElement.dataset.theme =
    theme === 'system' ? (media.matches ? 'dark' : 'light') : theme;
}
media.addEventListener('change', applyTheme);
applyTheme();
document.documentElement.lang = getLang();
class APIError extends Error {
  constructor(message, status) {
    super(message);
    this.status = status;
  }
}
async function request(path, { method = 'GET', body, auth = token, tag = '' } = {}) {
  const headers = {};
  if (auth) headers.Authorization = 'Bearer ' + auth;
  if (body !== undefined) headers['Content-Type'] = 'application/json';
  if (tag) headers['If-None-Match'] = tag;
  const res = await fetch(path, {
    method,
    headers,
    body: body === undefined ? undefined : JSON.stringify(body),
    signal: AbortSignal.timeout(9000),
    cache: 'no-store',
  });
  if (res.status === 304) return { unchanged: true };
  const json = await res.json().catch(() => ({}));
  if (!res.ok) throw new APIError(json.error || 'HTTP ' + res.status, res.status);
  return { value: json, tag: res.headers.get('ETag') || '' };
}
const post = (path, body, auth) => request(path, { method: 'POST', body, auth });
function say(text = '', kind = '') {
  noticeText = text;
  noticeKind = kind;
  if ($('notice')) {
    $('notice').textContent = text;
    $('notice').className = 'notice ' + kind;
  }
  $('announcement').textContent = text;
}
function syncStatus() {
  const label = $('connection-label');
  if (label) {
    label.textContent = t(offline ? 'Offline · stale data' : 'Connected');
    label.className = 'connection-state ' + (offline ? 'offline' : '');
  }
  if ($('updated'))
    $('updated').textContent = offline
      ? t('Offline · stale data')
      : lastSync
        ? t('Last updated') + ' ' + ui.dateTime(lastSync)
        : '';
}
function setBusy(value) {
  busy = value;
  root.setAttribute('aria-busy', String(value));
  root.inert = value;
}
function showWelcome(login = false, message = '', kind = '') {
  screen = login ? 'login' : 'welcome';
  root.innerHTML = ui.welcome(login);
  say(message, kind);
  if (login) $('token')?.focus();
}
function resetContext() {
  generation++;
  refreshSeq++;
  token = '';
  role = '';
  dataset = 'demo';
  events = [];
  eventId = '';
  data = null;
  etag = '';
  page = 'overview';
  editor = null;
  dirty = false;
  eventSearch = eventFilter = recordSearch = recordFilter = '';
  recordPage = 0;
  pending.clear();
  lastSync = null;
  offline = false;
  $('print-report').replaceChildren();
  setBusy(false);
}
function expire() {
  resetContext();
  showWelcome(false, t('Session ended. Open a new demo or reconnect.'), 'warn');
}
function renderShell() {
  screen = 'workspace';
  root.innerHTML = ui.shell({ page, role, dataset, events, eventId });
  renderPage();
  syncStatus();
  say(noticeText, noticeKind);
}
function renderPage() {
  const content = $('content');
  if (!content) return;
  renderedRevision = data?.event?.revision ?? -1;
  if (page === 'settings') {
    content.innerHTML = ui.settings(theme, role, dataset);
    return;
  }
  if (page === 'events') {
    content.innerHTML = ui.eventsPage(events, eventId, editor, eventFilter, eventSearch);
    return;
  }
  if (page === 'factors') {
    content.innerHTML = ui.factorPage(factors);
    return;
  }
  if (!data) {
    content.innerHTML = ui.card(
      t('Could not load event.'),
      ui.empty(t('Select an event'), ui.btn('Retry', 'refresh', 'primary')),
    );
    return;
  }
  const views = {
    overview: () => ui.overview(data, factors),
    sustainability: () => ui.sustainability(data, factors),
    'count-history': () => ui.recordsPage(data, factors, 'count', recordSearch, recordPage, true),
    attendance: () => ui.attendance(data, factors),
    economics: () => ui.economics(data),
    travel: () => ui.travel(data, factors),
    cameras: () => ui.cameras(data, role),
    records: () => ui.recordsPage(data, factors, recordFilter, recordSearch, recordPage),
    reports: () => ui.reports(data, factors),
  };
  content.innerHTML = (views[page] ?? views.overview)();
  if (page === 'travel') {
    for (const l of content.querySelectorAll('.leg')) syncLeg(l);
    legNumbers();
    updatePreview();
  }
  if (data.event.status === 'closed')
    for (const button of content.querySelectorAll(
      '#count-form button[type=submit],#business-form button[type=submit],#journey-form button[type=submit]',
    ))
      button.disabled = true;
}
async function loadList(ds = dataset) {
  return (await request('/api/events?dataset=' + encodeURIComponent(ds))).value.events;
}
async function loadState(ds, ev, previousTag = '') {
  return request(
    '/api/data?dataset=' + encodeURIComponent(ds) + '&event=' + encodeURIComponent(ev),
    { tag: previousTag },
  );
}
async function connect(demo, operatorToken = '') {
  if (busy) return;
  setBusy(true);
  say(t('Connecting…'));
  let createdDemo = '';
  try {
    let nextToken = operatorToken,
      nextRole = 'operator';
    if (demo) {
      const r = await post('/api/demo', {}, '');
      nextToken = r.value.token;
      createdDemo = nextToken;
      nextRole = 'demo';
    } else {
      const r = await request('/api/session', { auth: nextToken });
      if (r.value.role !== 'operator') throw new Error('Operator token required');
    }
    token = nextToken;
    role = nextRole;
    dataset = demo ? 'demo' : 'live';
    factors = (await request('/api/factors', { auth: '' })).value;
    events = await loadList(dataset);
    eventId = events[0]?.id ?? '';
    if (eventId) {
      const r = await loadState(dataset, eventId);
      data = r.value;
      etag = r.tag;
    }
    generation++;
    dirty = false;
    page = 'overview';
    lastSync = new Date();
    offline = false;
    noticeText = noticeKind = '';
    renderShell();
    if (!eventId) await navigate('events');
    $('main')?.focus();
  } catch (e) {
    if (createdDemo) post('/api/logout', {}, createdDemo).catch(() => {});
    resetContext();
    showWelcome(!demo, e.message, 'error');
  } finally {
    setBusy(false);
    if (token) $('main')?.focus();
  }
}
function modal(title, body, primary = 'Confirm void', danger = false) {
  return new Promise((resolve) => {
    const previous = document.activeElement;
    const el = document.createElement('dialog');
    el.className = 'dialog';
    el.setAttribute('aria-modal', 'true');
    el.setAttribute('aria-label', title);
    el.innerHTML =
      '<form method="dialog" class="form"><h2>' +
      ui.esc(title) +
      '</h2>' +
      body +
      '<div class="row wrap">' +
      '<button class="btn quiet" type="submit" value="cancel" formnovalidate>' +
      ui.tr('Cancel') +
      '</button>' +
      '<button class="btn ' +
      (danger ? 'danger-btn' : 'primary') +
      '" type="submit" value="confirm">' +
      ui.tr(primary) +
      '</button></div></form>';
    document.body.append(el);
    el.addEventListener(
      'close',
      () => {
        const form = el.querySelector('form');
        const result = el.returnValue === 'confirm' ? Object.fromEntries(new FormData(form)) : null;
        el.remove();
        if (previous?.isConnected) previous.focus();
        resolve(result);
      },
      { once: true },
    );
    el.showModal();
  });
}
async function discard() {
  if (!dirty) return true;
  const ok = await modal(
    t('Discard unsaved changes?'),
    '<p class="muted">' + ui.tr('Discard unsaved changes?') + '</p>',
    'Discard',
    true,
  );
  return ok !== null;
}
function navHighlight() {
  for (const b of root.querySelectorAll('[data-nav]')) {
    if (b.dataset.nav === (b.hasAttribute('data-primary') ? ui.primaryPage(page) : page))
      b.setAttribute('aria-current', 'page');
    else b.removeAttribute('aria-current');
  }
  if ($('section-nav')) $('section-nav').innerHTML = ui.sectionNav(page);
  if ($('event-switch')) $('event-switch').open = false;
  if ($('more-panel')) $('more-panel').hidden = true;
  $('more-btn')?.setAttribute('aria-expanded', 'false');
}
async function navigate(next) {
  if (busy || !ui.NAV.some(([k]) => k === next)) return;
  if (next === page) {
    navHighlight();
    return;
  }
  if (!(await discard())) return;
  dirty = false;
  editor = null;
  page = next;
  recordPage = 0;
  recordSearch = '';
  recordFilter = next === 'count-history' ? 'count' : '';
  say('');
  navHighlight();
  renderPage();
  $('main')?.focus();
  window.scrollTo({ top: 0, behavior: 'instant' });
}
async function changeContext(ds, ev, nextPage = page) {
  if (busy) return false;
  if (!(await discard())) {
    if ($('dataset')) $('dataset').value = dataset;
    return false;
  }
  setBusy(true);
  const g = ++generation;
  say(t('Loading event…'));
  try {
    const list = await loadList(ds);
    const chosen = ev && list.some((e) => e.id === ev) ? ev : (list[0]?.id ?? '');
    const r = chosen ? await loadState(ds, chosen) : null;
    if (g !== generation) return false;
    dataset = ds;
    events = list;
    eventId = chosen;
    data = r?.value ?? null;
    etag = r?.tag ?? '';
    lastSync = new Date();
    offline = false;
    dirty = false;
    editor = null;
    page = nextPage;
    eventSearch = eventFilter = recordSearch = recordFilter = '';
    recordPage = 0;
    noticeText = noticeKind = '';
    renderShell();
    return true;
  } catch (e) {
    if (e.status === 401) {
      expire();
      return false;
    }
    if ($('dataset')) $('dataset').value = dataset;
    say(e.message, 'error');
    return false;
  } finally {
    setBusy(false);
  }
}
async function refresh({ force = false, render = true } = {}) {
  if (!token || !eventId) return false;
  const g = generation,
    ds = dataset,
    ev = eventId,
    seq = ++refreshSeq;
  try {
    const r = await loadState(ds, ev, force ? '' : etag);
    if (g !== generation || seq !== refreshSeq || !token) return false;
    const changed = !r.unchanged;
    if (changed) {
      data = r.value;
      etag = r.tag;
    }
    offline = false;
    lastSync = new Date();
    syncStatus();
    if (noticeKind === 'warn' && noticeText === t('Offline · stale data')) say('');
    const focus = document.activeElement;
    const content = $('content');
    const focusInside = content?.contains(focus);
    const focusControl = focusInside && /^(INPUT|SELECT|TEXTAREA)$/.test(focus.tagName);
    const needsRender =
      renderedRevision !== data?.event?.revision || page === 'cameras' || page === 'overview';
    if (
      render &&
      !dirty &&
      !editor &&
      (force || (needsRender && !['events', 'settings', 'factors'].includes(page) && !focusControl))
    ) {
      const oldAction = focusInside ? focus.dataset.action : null,
        oldId = focusInside ? focus.dataset.id : null;
      renderPage();
      if (oldAction)
        [...content.querySelectorAll('[data-action]')]
          .find((x) => x.dataset.action === oldAction && x.dataset.id === oldId)
          ?.focus();
    }
    return true;
  } catch (e) {
    if (g !== generation || seq !== refreshSeq || !token) return false;
    if (e.status === 401) {
      expire();
      return false;
    }
    offline = true;
    syncStatus();
    if (!noticeText || noticeKind === 'warn') say(t('Offline · stale data'), 'warn');
    return false;
  }
}
async function lock() {
  if (busy) return;
  const confirm = await modal(
    t('Lock workspace'),
    '<p>' +
      ui.tr('This action will end the current session.') +
      '</p>' +
      (dirty ? '<p class="notice warn">' + ui.tr('Discard unsaved changes?') + '</p>' : ''),
    'Lock',
    true,
  );
  if (confirm === null) return;
  const old = token;
  resetContext();
  showWelcome(false, t('Session ended. Open a new demo or reconnect.'));
  if (old) post('/api/logout', {}, old).catch(() => {});
}
function formObject(form) {
  return Object.fromEntries(new FormData(form));
}
function freshId() {
  return crypto.randomUUID();
}
function signature(path, body) {
  return JSON.stringify([path, body]);
}
async function save(path, body, { onSuccess, form, requestId = true } = {}) {
  if (busy || !token) return false;
  const sign = signature(path, body);
  if (requestId && !pending.has(sign)) pending.set(sign, freshId());
  const payload = requestId ? { ...body, id: pending.get(sign) } : body;
  const g = generation;
  ++refreshSeq;
  setBusy(true);
  say(t('Working…'));
  let committed = false,
    updated = false;
  try {
    const r = await post(path, payload);
    committed = true;
    pending.delete(sign);
    if (g !== generation) return true;
    dirty = false;
    if (onSuccess) {
      await onSuccess(r.value);
      updated = true;
    } else {
      updated = await refresh({ force: true, render: false });
      if (g !== generation || !token) return true;
      if (updated) renderPage();
      else if (form?.isConnected) {
        form.reset();
        if (form.id === 'journey-form') {
          for (const l of form.querySelectorAll('.leg')) syncLeg(l);
          updatePreview();
        }
      }
    }
    if (g === generation && token)
      say(
        updated
          ? t('Saved successfully.')
          : t('Saved successfully.') + ' ' + t('Offline · stale data'),
        updated ? '' : 'warn',
      );
    return true;
  } catch (e) {
    if (g !== generation) return committed;
    if (e.status === 401) {
      expire();
      return committed;
    }
    if (committed) {
      dirty = false;
      editor = null;
      form?.reset();
      if ($('event-editor')) $('event-editor').replaceChildren();
      offline = true;
      syncStatus();
      say(t('Saved successfully.') + ' ' + t('Offline · stale data'), 'warn');
      return true;
    }
    if (e.status && e.status >= 400 && e.status < 500 && e.status !== 409) pending.delete(sign);
    say(
      t('Unable to save.') + ' ' + e.message + ' ' + t('Retry unchanged to reuse the request ID.'),
      'error',
    );
    return false;
  } finally {
    setBusy(false);
    if (committed && token) $('content')?.querySelector('input:not([type=hidden]),button')?.focus();
  }
}
function syncLeg(leg, { reset = false } = {}) {
  const get = (n) => leg.querySelector('[name="' + n + '"]'),
    mode = get('mode').value,
    f = factors[mode];
  if (!f) return;
  const need = f.unit === 'vehicle-km',
    occ = get('occupancy'),
    cf = get('customFactor'),
    cs = get('customSource'),
    custom = get('custom');
  if (reset) {
    occ.value = '';
    cf.value = '';
    cs.value = '';
    custom.checked = false;
  }
  occ.disabled = !need;
  leg.querySelector('.occupancy').hidden = !need;
  occ.max = mode === 'bus_diesel' ? 150 : 8;
  leg.querySelector('.custom-fields').hidden = !custom.checked;
  cf.disabled = cs.disabled = !custom.checked;
  cf.placeholder = 'kg CO₂e / ' + f.unit;
  leg.querySelector('.factor-note').textContent =
    String(Number(f.value.toFixed(8))) + ' kg CO₂e/' + f.unit + ' · ' + f.note;
}
function readJourney(form) {
  const people = Number(form.elements.people.value);
  const legs = [...form.querySelectorAll('.leg')].map((l) => {
    const get = (n) => l.querySelector('[name="' + n + '"]');
    const mode = get('mode').value,
      x = { mode, km: Number(get('km').value), trips: Number(get('trips').value) };
    if (factors[mode].unit === 'vehicle-km') x.occupancy = Number(get('occupancy').value);
    if (get('custom').checked) {
      x.customFactor = Number(get('customFactor').value);
      x.customSource = get('customSource').value;
    }
    return x;
  });
  return { people, legs };
}
function updatePreview() {
  const form = $('journey-form'),
    preview = $('journey-preview');
  if (!form || !preview) return;
  if (!form.checkValidity()) {
    preview.textContent = t('Fill the required fields to preview.');
    return;
  }
  try {
    const j = journey(readJourney(form));
    preview.innerHTML =
      '<span class="label">' +
      ui.tr('Travel emissions') +
      '</span><strong class="big-num num">' +
      ui.fmt(j.totalKg, 3) +
      ' kg CO₂e</strong><small>' +
      ui.fmt(j.totalKg / j.people, 3) +
      ' ' +
      ui.tr('kg CO₂e / surveyed person') +
      '</small><div class="detail-list">' +
      j.legs.map((l) => ui.detail(ui.modeName(l.mode, factors), ui.fmt(l.kg, 3) + ' kg')).join('') +
      '</div>';
  } catch (e) {
    preview.textContent = e.message;
  }
}
function legNumbers() {
  const legs = [...document.querySelectorAll('.leg')];
  legs.forEach((l, i) => {
    l.querySelector('h3').textContent = t('Journey leg') + ' ' + (i + 1);
    l.querySelector('[data-action=remove-leg]').disabled = legs.length === 1;
  });
  const add = root.querySelector('[data-action=add-leg]');
  if (add) add.disabled = legs.length >= 12;
}
function updateEventList() {
  const target = $('event-list');
  if (target)
    target.innerHTML = ui.eventCards(
      events.filter(
        (e) =>
          (!eventFilter || e.status === eventFilter) &&
          (e.name + ' ' + e.venue).toLowerCase().includes(eventSearch.toLowerCase()),
      ),
      eventId,
    );
}
function updateRecordList() {
  const target = $('record-results');
  if (!target || !data) return;
  const kind = page === 'count-history' ? 'count' : recordFilter;
  const arr = data.records
    .filter(
      (r) =>
        (!kind || r.kind === kind) &&
        (r.id + ' ' + ui.recordDetail(r, factors))
          .toLowerCase()
          .includes(recordSearch.toLowerCase()),
    )
    .reverse();
  const total = Math.max(1, Math.ceil(arr.length / 25));
  recordPage = Math.max(0, Math.min(recordPage, total - 1));
  target.innerHTML = ui.recordResults(
    arr.slice(recordPage * 25, (recordPage + 1) * 25),
    factors,
    recordPage,
    total,
    arr.length,
  );
}
async function showEditor(newEditor) {
  if (!(await discard())) return;
  dirty = false;
  editor = newEditor;
  $('event-editor').innerHTML = ui.card(
    t(editor.id ? 'Edit event' : 'Create event'),
    ui.eventForm(editor.id ? editor : null),
  );
  $('event-editor').querySelector('input')?.focus();
}
async function voidRecord(kind, id) {
  const result = await modal(
    t('Void record'),
    '<p>' +
      ui.tr(
        'Keep the original record and exclude it from totals. Enter a reason, then add a replacement if needed.',
      ) +
      '</p>' +
      ui.field(
        t('Reason'),
        '<textarea name="reason" required maxlength="200" rows="3"></textarea>',
      ),
    'Confirm void',
    true,
  );
  if (result)
    await save('/api/corrections', { dataset, eventId, kind, targetId: id, reason: result.reason });
}
function csvCell(value) {
  let s = String(value ?? '');
  if (typeof value !== 'number' && /^[\s]*[=+\-@\t\r]/.test(s)) s = "'" + s;
  return '"' + s.replaceAll('"', '""') + '"';
}
function download(name, rows) {
  const blob = new Blob(['\uFEFF' + rows.map((r) => r.map(csvCell).join(',')).join('\r\n')], {
    type: 'text/csv;charset=utf-8',
  });
  const url = URL.createObjectURL(blob),
    a = document.createElement('a');
  a.href = url;
  a.download = name;
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
function exportJourneys() {
  if (!data || offline) return say(t('Offline · stale data'), 'warn');
  const rows = [
    [
      'dataset',
      'event_id',
      'event_name',
      'journey_id',
      'recorded_utc',
      'group_people',
      'leg',
      'mode',
      'one_way_km',
      'trips',
      'occupancy',
      'factor_kg',
      'factor_unit',
      'factor_year',
      'factor_source',
      'factor_url',
      'factor_note',
      'passenger_km',
      'kg_co2e',
    ],
  ];
  for (const j of data.journeys)
    j.legs.forEach((l, i) =>
      rows.push([
        dataset,
        eventId,
        data.event.name,
        j.id,
        j.created,
        j.people,
        i + 1,
        String(l.mode),
        l.km,
        l.trips,
        l.occupancy,
        l.factor.value,
        l.factor.unit,
        l.factor.year,
        l.factor.source,
        l.factor.url,
        l.factor.note,
        l.passengerKm,
        l.kg,
      ]),
    );
  download('crowdx-' + dataset + '-' + eventId + '-journeys.csv', rows);
}
function exportRecords() {
  if (!data || offline) return say(t('Offline · stale data'), 'warn');
  const rows = [
    [
      'dataset',
      'event_id',
      'event_name',
      'kind',
      'record_id',
      'recorded_utc',
      'voided',
      'details',
      'record_json',
    ],
  ];
  for (const r of data.records)
    rows.push([
      dataset,
      eventId,
      data.event.name,
      r.kind,
      r.id,
      r.created,
      r.voided,
      ui.recordDetail(r, factors),
      JSON.stringify(r),
    ]);
  download('crowdx-' + dataset + '-' + eventId + '-records.csv', rows);
}
function preparePrint() {
  if (!data || offline) {
    $('print-report').textContent = t('No data');
    return;
  }
  $('print-report').innerHTML = ui.reportDocument(data, factors);
}
function printReport() {
  if (!data || offline) return say(t('Offline · stale data'), 'warn');
  preparePrint();
  window.print();
}
window.addEventListener('beforeprint', preparePrint);
window.addEventListener('afterprint', () => $('print-report').replaceChildren());
root.addEventListener('click', async (e) => {
  const el = e.target.closest('button');
  if (!el || busy || el.disabled) return;
  if (el.dataset.nav) return navigate(el.dataset.nav);
  const action = el.dataset.action;
  if (!action) return;
  if (action.startsWith('nav:')) return navigate(action.slice(4));
  switch (action) {
    case 'demo':
      return connect(true);
    case 'login':
      return showWelcome(true);
    case 'welcome':
      return showWelcome();
    case 'lock':
      return lock();
    case 'refresh':
      return refresh({ force: true });
    case 'more': {
      const panel = $('more-panel');
      panel.hidden = !panel.hidden;
      el.setAttribute('aria-expanded', String(!panel.hidden));
      if (!panel.hidden) panel.querySelector('button')?.focus();
      return;
    }
    case 'create-event':
      return showEditor({});
    case 'edit-event':
      return showEditor(events.find((x) => x.id === el.dataset.id));
    case 'switch-event':
      if ($('event-switch')) $('event-switch').open = false;
      return changeContext(dataset, el.dataset.id, page);
    case 'open-event':
      return changeContext(dataset, el.dataset.id, 'overview');
    case 'close-editor':
      if (await discard()) {
        editor = null;
        dirty = false;
        $('event-editor').replaceChildren();
      }
      return;
    case 'add-leg': {
      const container = $('legs');
      if (container.children.length >= 12) return;
      container.insertAdjacentHTML(
        'beforeend',
        ui.legMarkup(factors, container.children.length + 1),
      );
      syncLeg(container.lastElementChild);
      dirty = true;
      legNumbers();
      updatePreview();
      container.lastElementChild.querySelector('select').focus();
      return;
    }
    case 'remove-leg':
      if ($('legs').children.length > 1) {
        el.closest('.leg').remove();
        dirty = true;
        legNumbers();
        updatePreview();
        $('legs').querySelector('select')?.focus();
      }
      return;
    case 'records-prev':
      recordPage--;
      return updateRecordList();
    case 'records-next':
      recordPage++;
      return updateRecordList();
    case 'void-record':
      return voidRecord(el.dataset.kind, el.dataset.id);
    case 'export-journeys':
      return exportJourneys();
    case 'export-records':
      return exportRecords();
    case 'print':
      return printReport();
    case 'copy-camera':
      try {
        await navigator.clipboard.writeText($('camera-command').textContent);
        say(t('Copied.'));
      } catch {
        say(t('Copy failed. Select and copy the command manually.'), 'warn');
      }
      return;
  }
});
root.addEventListener('input', (e) => {
  const target = e.target;
  if (target.id === 'event-search') {
    eventSearch = target.value;
    updateEventList();
    return;
  }
  if (target.id === 'record-search') {
    recordSearch = target.value;
    recordPage = 0;
    updateRecordList();
    return;
  }
  if (target.closest('#count-form,#business-form,#journey-form,#event-form')) {
    dirty = true;
    if (target.closest('#journey-form')) updatePreview();
  }
});
root.addEventListener('change', async (e) => {
  const x = e.target;
  if (busy) return;
  if (x.id === 'dataset') return changeContext(x.value, '', 'overview');
  if (x.id === 'event-filter') {
    eventFilter = x.value;
    return updateEventList();
  }
  if (x.id === 'record-filter') {
    recordFilter = x.value;
    recordPage = 0;
    return updateRecordList();
  }
  if (x.id === 'theme') {
    theme = x.value;
    savePref('crowdx-theme', theme);
    applyTheme();
    return;
  }
  if (x.id === 'locale' || x.id === 'welcome-language') {
    if (!(await discard())) {
      x.value = getLang();
      return;
    }
    const focusId = x.id,
      loginDraft = screen === 'login' ? $('token')?.value : undefined;
    setLang(x.value);
    document.documentElement.lang = getLang();
    savePref('crowdx-language', getLang());
    dirty = false;
    if (token) renderShell();
    else {
      showWelcome(screen === 'login');
      if (loginDraft !== undefined && $('token')) $('token').value = loginDraft;
    }
    $(focusId)?.focus({ preventScroll: true });
    return;
  }
  if (x.closest('#journey-form')) {
    dirty = true;
    const leg = x.closest('.leg');
    if (leg && x.name === 'mode') syncLeg(leg, { reset: true });
    if (leg && x.name === 'custom') syncLeg(leg);
    updatePreview();
  }
  if (x.closest('#count-form,#business-form,#event-form')) dirty = true;
});
root.addEventListener('submit', async (e) => {
  e.preventDefault();
  if (busy) return;
  const form = e.target;
  if (!form.checkValidity()) return;
  const v = formObject(form),
    base = { dataset, eventId };
  switch (form.id) {
    case 'connect-form':
      return connect(false, v.token.trim());
    case 'count-form':
      return save('/api/update', { ...base, source: 'manual', count: Number(v.count) }, { form });
    case 'business-form':
      return save(
        '/api/business',
        {
          ...base,
          revenue: Number(v.revenue),
          cost: Number(v.cost),
          visitors: Number(v.visitors),
          surveyComparable: v.surveyComparable === 'on',
        },
        { form },
      );
    case 'journey-form':
      try {
        const b = readJourney(form);
        journey(b);
        return save('/api/journeys', { ...base, ...b }, { form });
      } catch (err) {
        say(err.message, 'error');
        return;
      }
    case 'event-form': {
      const edit = form.dataset.edit,
        b = { dataset, name: v.name, venue: v.venue, start: v.start, end: v.end, status: v.status };
      if (edit) {
        b.eventId = edit;
        b.revision = Number(form.dataset.revision);
      }
      if (edit && v.status === 'closed' && events.find((x) => x.id === edit)?.status !== 'closed') {
        const yes = await modal(
          t('Event closed'),
          '<p>' + ui.tr('Event is closed. Reopen it in Events to record new activity.') + '</p>',
          'Save event',
          true,
        );
        if (yes === null) return;
      }
      return save(edit ? '/api/event-settings' : '/api/events', b, {
        requestId: !edit,
        form,
        onSuccess: async (result) => {
          const chosen = edit ? eventId : result.data.id;
          const list = await loadList();
          const r = await loadState(dataset, chosen);
          editor = null;
          events = list;
          eventId = chosen;
          data = r.value;
          etag = r.tag;
          lastSync = new Date();
          offline = false;
          if (!edit) page = 'overview';
          renderShell();
        },
      });
    }
  }
});
window.addEventListener('beforeunload', (e) => {
  if (dirty) {
    e.preventDefault();
    e.returnValue = '';
  }
});
document.addEventListener('click', (e) => {
  const menu = $('event-switch');
  if (menu?.open && !menu.contains(e.target)) menu.open = false;
  const more = $('more-panel'),
    trigger = $('more-btn');
  if (more && !more.hidden && !more.contains(e.target) && !trigger?.contains(e.target)) {
    more.hidden = true;
    trigger?.setAttribute('aria-expanded', 'false');
  }
});
window.addEventListener('keydown', (e) => {
  if (e.key === 'Escape' && $('event-switch')?.open) {
    $('event-switch').open = false;
    $('event-switch').querySelector('summary').focus();
    return;
  }
  if (e.key === 'Escape' && $('more-panel') && !$('more-panel').hidden) {
    $('more-panel').hidden = true;
    $('more-btn').setAttribute('aria-expanded', 'false');
    $('more-btn').focus();
  }
});
setInterval(async () => {
  if (!token || busy || polling || document.hidden) return;
  polling = true;
  try {
    await refresh();
  } finally {
    polling = false;
  }
}, 3000);
showWelcome();
