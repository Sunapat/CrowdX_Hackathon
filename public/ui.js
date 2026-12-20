import { t, getLang } from './i18n.js';
export const esc = (value) =>
  String(value ?? '').replace(
    /[&<>"']/g,
    (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c],
  );
export const tr = (key) => esc(t(key));
export function fmt(n, d = 2) {
  if (n == null) return '—';
  const v = Number(n);
  const adjusted = v + Math.sign(v) * Number.EPSILON * Math.max(1, Math.abs(v));
  return adjusted.toLocaleString(getLang() === 'th' ? 'th-TH' : 'en-US', {
    maximumFractionDigits: d,
  });
}
export const money = (n) => (n == null ? '—' : '฿' + fmt(n));
export const dateTime = (value) =>
  value
    ? new Date(value).toLocaleString(getLang() === 'th' ? 'th-TH' : 'en-GB', {
        timeZone: 'Asia/Bangkok',
        dateStyle: 'medium',
        timeStyle: 'short',
      })
    : '—';
const paths = {
  overview:
    '<rect x="3" y="3" width="7" height="7" rx="1.5"/><rect x="14" y="3" width="7" height="7" rx="1.5"/><rect x="3" y="14" width="7" height="7" rx="1.5"/><rect x="14" y="14" width="7" height="7" rx="1.5"/>',
  events: '<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M7 3v4m10-4v4M3 11h18"/>',
  attendance:
    '<circle cx="9" cy="8" r="3"/><path d="M3 20v-2a6 6 0 0 1 12 0v2m2-15a3 3 0 0 1 0 6m1 3a5 5 0 0 1 3 4v2"/>',
  economics:
    '<rect x="3" y="5" width="18" height="14" rx="3"/><path d="M21 10h-5a2 2 0 0 0 0 4h5m-5-2h.01"/>',
  travel: '<path d="M4 19C4 9 11 4 21 3c0 10-5 17-15 17m-3 1L17 7"/>',
  cameras: '<rect x="3" y="6" width="13" height="12" rx="2"/><path d="m16 10 5-3v10l-5-3"/>',
  records: '<rect x="4" y="3" width="16" height="18" rx="2"/><path d="M8 8h8m-8 4h8m-8 4h5"/>',
  reports: '<path d="M5 3h9l5 5v13H5zM14 3v5h5M9 16v-3m3 3V9m3 7v-5"/>',
  factors:
    '<path d="M4 6h16M4 12h16M4 18h16"/><circle cx="8" cy="6" r="2" fill="currentColor"/><circle cx="15" cy="12" r="2" fill="currentColor"/><circle cx="10" cy="18" r="2" fill="currentColor"/>',
  settings:
    '<circle cx="12" cy="12" r="3"/><path d="m12 3 1.5 2.5 3 .8 2.6-.3 1.4 2.4-1.6 2.2v3l1.6 2.2-1.4 2.4-2.6-.3-3 .8L12 21l-1.5-2.5-3-.8-2.6.3-1.4-2.4L5 13.4v-3L3.5 8.2l1.4-2.4 2.6.3 3-.8L12 3Z"/>',
  more: '<circle cx="5" cy="12" r="1"/><circle cx="12" cy="12" r="1"/><circle cx="19" cy="12" r="1"/>',
  chevron: '<path d="m6 9 6 6 6-6"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  arrow: '<path d="m9 6 6 6-6 6"/>',
  back: '<path d="m15 6-6 6 6 6"/>',
  lock: '<rect x="5" y="10" width="14" height="11" rx="2"/><path d="M8 10V7a4 4 0 0 1 8 0v3m-4 4v3"/>',
  refresh: '<path d="M20 10a8 8 0 1 0-2 8m2-15v7h-7"/>',
};
export const icon = (name) =>
  '<span class="icon" aria-hidden="true"><svg viewBox="0 0 24 24" width="21" height="21" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round">' +
  (paths[name] ?? paths.more) +
  '</svg></span>';
export const mark = () =>
  '<span class="mark"><img src="/favicon.svg" alt="" width="38" height="38"></span>';
export const btn = (label, action, kind = '', ic = '', extra = '') =>
  '<button type="button" class="btn ' +
  kind +
  '" data-action="' +
  esc(action) +
  '" ' +
  extra +
  '>' +
  (ic ? icon(ic) : '') +
  tr(label) +
  '</button>';
export const submit = (label) =>
  '<button class="btn primary" type="submit">' + tr(label) + '</button>';
export const badge = (label, kind = '') =>
  '<span class="badge ' + kind + '">' + esc(label) + '</span>';
export const pageTitle = (title, desc = '', actions = '') =>
  '<div class="page-head"><div><h1>' +
  esc(title) +
  '</h1>' +
  (desc ? '<p>' + esc(desc) + '</p>' : '') +
  '</div>' +
  actions +
  '</div>';
export const card = (title, body, action = '', extra = '') =>
  '<section class="card ' +
  extra +
  '"><div class="card-head"><h2>' +
  esc(title) +
  '</h2>' +
  action +
  '</div>' +
  body +
  '</section>';
export const empty = (msg, action = '') =>
  '<div class="empty"><p>' + esc(msg) + '</p>' + action + '</div>';
export const detail = (label, value, sub = '') =>
  '<div class="detail-row"><div>' +
  esc(label) +
  (sub ? '<small>' + esc(sub) + '</small>' : '') +
  '</div><strong>' +
  esc(value) +
  '</strong></div>';
export const field = (label, control, hint = '') =>
  '<label class="field">' +
  esc(label) +
  control +
  (hint ? '<small>' + esc(hint) + '</small>' : '') +
  '</label>';
export const inp = (name, type = 'text', val = '', attrs = '') =>
  '<input name="' +
  esc(name) +
  '" type="' +
  esc(type) +
  '" value="' +
  esc(val) +
  '" ' +
  attrs +
  '>';
export const select = (name, options, value, attrs = '') =>
  '<span class="select-control"><select name="' +
  esc(name) +
  '" ' +
  attrs +
  '>' +
  options
    .map(
      ([k, label]) =>
        '<option value="' +
        esc(k) +
        '" ' +
        (k === value ? 'selected' : '') +
        '>' +
        esc(label) +
        '</option>',
    )
    .join('') +
  '</select><span class="select-chevron" aria-hidden="true">' +
  icon('chevron') +
  '</span></span>';
export const statusName = (s) => t({ draft: 'Draft', active: 'Active', closed: 'Closed' }[s] ?? s);
export const statusBadge = (s) => badge(statusName(s), s === 'active' ? 'good' : '');
export const sourceName = (s) =>
  t({ manual: 'Manual', vision: 'Vision', entry: 'Entry crossing', exit: 'Exit crossing' }[s] ?? s);
export const kindName = (k) =>
  t(
    { journey: 'Journey', count: 'Count', business: 'Financials', correction: 'Correction' }[k] ??
      k,
  );
const modesLabel = {
  bts: 'BTS Green Line',
  mrt: 'MRT (BEM rail)',
  bus: 'Local bus (UK proxy)',
  bus_diesel: 'Diesel bus (Thai scenario)',
  car: 'Average car (UK proxy)',
  walk: 'Walk',
  bike: 'Bicycle (non-electric)',
};
export const modeName = (mode, factors = {}) =>
  t(modesLabel[String(mode)] ?? factors[String(mode)]?.label ?? String(mode));
const shortMode = {
  bts: 'BTS',
  mrt: 'MRT',
  bus: 'Bus',
  bus_diesel: 'Diesel bus',
  car: 'Car',
  walk: 'Walk',
  bike: 'Bicycle',
};
export const NAV = [
  ['overview', 'Overview'],
  ['events', 'Events'],
  ['attendance', 'Footfall'],
  ['cameras', 'Cameras'],
  ['count-history', 'History'],
  ['sustainability', 'Sustainability'],
  ['travel', 'Journeys'],
  ['factors', 'Methodology'],
  ['economics', 'Finances'],
  ['reports', 'Reports'],
  ['records', 'Activity history'],
  ['settings', 'Settings'],
];
const primary = [
  ['overview', 'Overview'],
  ['events', 'Events'],
  ['attendance', 'Footfall'],
  ['sustainability', 'Sustainability'],
  ['economics', 'Finances'],
  ['reports', 'Reports'],
];
const groups = {
  attendance: ['attendance', 'cameras', 'count-history'],
  sustainability: ['sustainability', 'travel', 'factors'],
  reports: ['reports', 'records'],
};
export const primaryPage = (page) =>
  Object.keys(groups).find((key) => groups[key].includes(page)) ?? page;
const navButton = (name, label, page, section = false) =>
  '<button class="nav-btn" type="button" data-nav="' +
  name +
  '" ' +
  (!section ? 'data-primary="true" ' : '') +
  (name === (section ? page : primaryPage(page)) ? 'aria-current="page"' : '') +
  '>' +
  (section ? '' : icon(name === 'sustainability' ? 'travel' : name)) +
  '<span class="nav-text">' +
  tr(label) +
  '</span></button>';
export function sectionNav(page) {
  const group = primaryPage(page),
    items = groups[group];
  if (!items) return '';
  return (
    '<nav class="section-nav" aria-label="' +
    tr('Section navigation') +
    '">' +
    items
      .map((name, i) =>
        navButton(
          name,
          i === 0
            ? group === 'reports'
              ? 'Event report'
              : 'Overview'
            : NAV.find(([key]) => key === name)[1],
          page,
          true,
        ),
      )
      .join('') +
    '</nav>'
  );
}
export function shell({ page, role, dataset, events, eventId }) {
  const event = events.find((e) => e.id === eventId);
  const eventName = event?.name ?? t('Select an event');
  const picker =
    '<details class="event-switch" id="event-switch"><summary class="glass event-trigger"><span class="event-name">' +
    esc(eventName) +
    '</span>' +
    icon('chevron') +
    '</summary><div class="event-popover glass"><small>' +
    tr('Select an event') +
    '</small>' +
    events
      .map(
        (e) =>
          '<button type="button" class="event-option" data-action="switch-event" data-id="' +
          esc(e.id) +
          '" ' +
          (e.id === eventId ? 'aria-current="true"' : '') +
          '><span>' +
          esc(e.name) +
          '</span>' +
          statusBadge(e.status) +
          '</button>',
      )
      .join('') +
    btn('Manage events', 'nav:events', 'quiet', 'events') +
    '</div></details>';
  return (
    '<div class="app-shell"><header class="topbar"><div class="header-inner"><div class="brand">' +
    mark() +
    '<span>CrowdX</span></div><nav class="desktop-nav glass" aria-label="' +
    tr('Main navigation') +
    '">' +
    primary.map(([n, l]) => navButton(n, l, page)).join('') +
    '</nav><div class="header-settings">' +
    navButton('settings', 'Settings', page) +
    '</div></div></header><main class="main" id="main" tabindex="-1"><div class="workspace-context"><div class="context-event">' +
    picker +
    (event ? statusBadge(event.status) : '') +
    '</div><div class="context-meta"><span class="badge ' +
    (dataset === 'demo' ? 'info' : '') +
    '">' +
    tr(dataset === 'demo' ? 'Demo data' : 'Operator data') +
    '</span><span id="connection-label" class="connection-state">' +
    tr('Connected') +
    '</span><small id="updated"></small></div></div>' +
    (dataset === 'demo'
      ? '<p class="demo-note">' +
        tr(
          role === 'demo'
            ? 'Demo data only. Changes are private to this temporary session.'
            : 'Operator demo data. Never use as actual performance.',
        ) +
        '</p>'
      : '') +
    '<div id="notice" class="notice" role="status"></div><div id="section-nav">' +
    sectionNav(page) +
    '</div><div id="content"></div></main><nav class="mobile-nav glass" aria-label="' +
    tr('Mobile navigation') +
    '">' +
    primary
      .slice(0, 4)
      .map(([n, l]) => navButton(n, l, page))
      .join('') +
    '<button class="nav-btn" id="more-btn" data-action="more" aria-expanded="false" aria-controls="more-panel">' +
    icon('more') +
    '<span>' +
    tr('More') +
    '</span></button></nav><nav class="more-panel glass" id="more-panel" hidden aria-label="' +
    tr('More') +
    '">' +
    [...primary.slice(4), ['settings', 'Settings']]
      .map(([n, l]) => navButton(n, l, page))
      .join('') +
    '</nav></div>'
  );
}
export function welcome(login = false) {
  const language = select(
    'locale',
    [
      ['en', 'English'],
      ['th', 'ไทย'],
    ],
    getLang(),
    'id="welcome-language" class="select" aria-label="' + tr('Language') + '"',
  );
  const header =
    '<header class="welcome-top"><div class="brand">' +
    mark() +
    'CrowdX</div><div class="welcome-language">' +
    language +
    '</div></header>';
  const footer =
    '<footer class="welcome-footer">' +
    tr('Travel emissions are estimates, not an entire event inventory.') +
    '</footer>';
  const back =
    '<button type="button" class="welcome-back" data-action="welcome">' +
    icon('back') +
    tr('Back') +
    '</button>';
  const token = inp(
    'token',
    'password',
    '',
    'required minlength="24" autocomplete="off" id="token"',
  );
  const form =
    '<form class="form" id="connect-form">' +
    field(
      t('Operator token'),
      token,
      t('Keep your token private. It is never saved in the browser.'),
    ) +
    submit('Connect') +
    '</form>';
  const connect =
    '<main id="main" class="login-stage"><div class="login-back-holder">' +
    back +
    '</div><section class="card login-card"><div class="mobile-back">' +
    back +
    '</div><h1>' +
    tr('Connect workspace') +
    '</h1><p class="muted">' +
    tr('Copy the operator token printed in your local terminal.') +
    '</p>' +
    form +
    '<p id="notice" class="notice" role="status"></p></section></main>';
  const preview =
    '<main id="main" class="welcome-content"><div class="welcome-copy"><h1>' +
    tr('Make every event count.') +
    '</h1><p>' +
    tr('See footfall, travel emissions and financial performance in one place.') +
    '</p><div class="row wrap">' +
    btn('Explore demo', 'demo', 'primary', 'arrow') +
    btn('Connect workspace', 'login', '', 'lock') +
    '</div><small>' +
    tr('Try a private, editable sample workspace. No token needed.') +
    '</small><p id="notice" class="notice" role="status"></p></div><div class="welcome-visual"><div class="welcome-visual-heading"><small class="sample-label">' +
    tr('Synthetic sample') +
    '</small><h2>' +
    tr('Demo preview') +
    ' · Green Expo</h2></div><div class="welcome-flow"><div><small>' +
    tr('Entries') +
    '</small><strong class="big-num num">320</strong></div><div><small>' +
    tr('Exits') +
    '</small><strong class="big-num num">110</strong></div></div><div class="welcome-manual"><small>' +
    tr('Manual entries') +
    '</small><strong>100</strong></div><div class="mini-grid"><div class="mini-card"><small>' +
    tr('Travel emissions') +
    '</small><span class="big-num num">93.75</span><small>kg CO₂e</small></div><div class="mini-card"><small>' +
    tr('Cost recovery') +
    '</small><span class="big-num num">150%</span><small>' +
    tr('Revenue exceeds cost') +
    '</small></div></div></div></main>';
  return '<div class="welcome">' + header + (login ? connect : preview) + footer + '</div>';
}
export function chart(s, factors) {
  const used = Object.entries(s.summary.byMode)
    .filter(([, v]) => v.passengerKm > 0)
    .sort((a, b) => b[1].kg - a[1].kg);
  if (!used.length)
    return empty(t('No journeys yet.'), btn('Record your first journey', 'nav:travel', 'primary'));
  const max = Math.max(1e-9, ...used.map(([, v]) => v.kg));
  return (
    '<div class="chart">' +
    used
      .map(
        ([mode, v]) =>
          '<div class="bar-row m-' +
          esc(mode) +
          '"><span>' +
          esc(t(shortMode[mode] ?? modeName(mode, factors))) +
          '</span><progress max="' +
          max +
          '" value="' +
          v.kg +
          '" aria-label="' +
          esc(modeName(mode, factors) + ' ' + fmt(v.kg) + ' kg CO₂e') +
          '"></progress><span class="chart-value">' +
          fmt(v.kg) +
          ' kg</span></div>',
      )
      .join('') +
    '<small>' +
    tr('Estimated kg CO₂e · surveyed journeys only') +
    '</small></div>'
  );
}
export function cameraStatus(c, now = Date.now()) {
  if (c.status === 'online' && now - Date.parse(c.updated) > 20000)
    return [t('Stale / offline'), 'warn'];
  return (
    {
      online: [t('Online'), 'good'],
      reconnecting: [t('Reconnecting'), 'warn'],
      stopped: [t('Stopped'), ''],
      error: [t('Error'), 'bad'],
    }[c.status] ?? [t('Unknown'), 'warn']
  );
}
const hasCameraData = (s) =>
  s.cameras.length > 0 ||
  s.records.some((r) => r.kind === 'count' && !r.voided && ['entry', 'exit'].includes(r.source));
export function cameraSummary(s) {
  const a = s.summary;
  const has = hasCameraData(s);
  return (
    '<div class="camera-summary"><div><small>' +
    tr('Camera entries') +
    '</small><b class="num">' +
    (has ? fmt(a.cameraFlow.entries, 0) : '—') +
    '</b></div><div><small>' +
    tr('Camera exits') +
    '</small><b class="num">' +
    (has ? fmt(a.cameraFlow.exits, 0) : '—') +
    '</b></div><div><small>' +
    tr('Track IDs') +
    '</small><b class="num">' +
    fmt(a.counts.vision, 0) +
    '</b></div></div><p class="muted">' +
    tr('Track IDs are not verified unique visitors.') +
    '</p><div class="detail-list">' +
    (s.cameras.length
      ? s.cameras
          .slice(0, 5)
          .map((c) => {
            const [label, kind] = cameraStatus(c);
            return (
              '<div class="detail-row"><span>' +
              esc(c.id) +
              '</span>' +
              badge(label, kind) +
              '</div>'
            );
          })
          .join('')
      : detail(
          t('Camera status'),
          s.dataset === 'demo' ? t('Simulation') : t('No cameras connected'),
        )) +
    '</div>'
  );
}
export function recordDetail(r, factors) {
  if (r.kind === 'journey')
    return (
      fmt(r.people, 0) +
      ' ' +
      t('people') +
      ' · ' +
      r.legs
        .map((l) => modeName(l.mode, factors) + ' ' + fmt(l.km) + ' km × ' + l.trips)
        .join(' / ') +
      ' · ' +
      fmt(r.totalKg) +
      ' kg CO₂e'
    );
  if (r.kind === 'count')
    return sourceName(r.source) + ' · +' + fmt(r.count, 0) + (r.cameraId ? ' · ' + r.cameraId : '');
  if (r.kind === 'business')
    return (
      t('Revenue') +
      ' ' +
      money(r.revenueCents / 100) +
      ' · ' +
      t('Cost') +
      ' ' +
      money(r.costCents / 100) +
      ' · ' +
      t('Verified attendees') +
      ' ' +
      fmt(r.visitors, 0)
    );
  return kindName(r.targetKind) + ' ' + r.targetId + ' · ' + r.reason;
}
function recent(s, factors, kind = '') {
  const records = s.records
    .filter((r) => !r.voided && (!kind || r.kind === kind))
    .slice(-4)
    .reverse();
  return records.length
    ? '<div class="detail-list">' +
        records
          .map(
            (r) =>
              '<div class="detail-row"><div><strong>' +
              esc(recordDetail(r, factors)) +
              '</strong><small>' +
              esc(dateTime(r.created)) +
              '</small></div></div>',
          )
          .join('') +
        '</div>'
    : empty(t('No records yet.'));
}
const closed = (s) =>
  s.event.status === 'closed'
    ? '<p class="notice warn">' +
      tr('Event is closed. Reopen it in Events to record new activity.') +
      '</p>'
    : '';
function visitorFlow(s, action = '') {
  const a = s.summary;
  const flow = a.cameraFlow;
  const observed = hasCameraData(s);
  const value = (n) => (observed ? fmt(n, 0) : '—');
  return (
    '<section class="card visitor-hero"><div class="card-head"><div><h2>' +
    tr('Visitor flow') +
    '</h2><small>' +
    tr('Camera line crossings') +
    '</small></div>' +
    action +
    '</div><div class="flow-metrics"><div><span>' +
    tr('Entries') +
    '</span><strong class="flow-number num" data-kpi="entries">' +
    value(flow.entries) +
    '</strong></div><div><span>' +
    tr('Exits') +
    '</span><strong class="flow-number num" data-kpi="exits">' +
    value(flow.exits) +
    '</strong></div></div><div class="flow-footer"><span>' +
    tr('Manual entries') +
    '</span><strong class="num" data-kpi="manual">' +
    fmt(a.counts.manual, 0) +
    '</strong></div><small>' +
    tr('Crossing counts are not unique visitors or occupancy.') +
    '</small></section>'
  );
}
function cameraHealth(s) {
  return s.cameras.length
    ? '<div class="detail-list">' +
        s.cameras
          .slice(0, 4)
          .map((c) => {
            const [label, kind] = cameraStatus(c);
            return (
              '<div class="detail-row"><div>' +
              esc(c.id) +
              '<small>' +
              esc(dateTime(c.updated)) +
              '</small></div>' +
              badge(label, kind) +
              '</div>'
            );
          })
          .join('') +
        '</div>'
    : empty(t('No cameras connected'));
}
export function overview(s, factors) {
  const a = s.summary,
    b = a.business;
  return (
    pageTitle(t('Overview')) +
    closed(s) +
    '<div class="overview-grid"><div class="hero-slot">' +
    visitorFlow(s, btn('Footfall', 'nav:attendance', 'quiet', 'arrow')) +
    '</div>' +
    card(
      t('Travel emissions'),
      '<div class="metric-value num">' +
        (a.kg == null ? '—' : fmt(a.kg)) +
        ' <small>kg CO₂e</small></div><small>' +
        esc(a.kg == null ? t('No journeys yet.') : fmt(a.people, 0) + ' ' + t('Surveyed people')) +
        '</small>',
      btn('Details', 'nav:sustainability', 'quiet', 'arrow'),
      'metric-slot',
    ) +
    card(
      t('Net result'),
      '<div class="metric-value num">' +
        money(b?.net) +
        '</div><small>' +
        esc(
          b?.breakEvenPercent == null
            ? t(b ? 'No financial ratio' : 'No financials')
            : t('Cost recovery') + ' · ' + fmt(b.breakEvenPercent) + '%',
        ) +
        '</small>',
      btn('Details', 'nav:economics', 'quiet', 'arrow'),
      'metric-slot',
    ) +
    card(
      t('Cameras'),
      cameraHealth(s),
      btn('Details', 'nav:cameras', 'quiet', 'arrow'),
      'health-slot',
    ) +
    card(
      t('Recent activity'),
      recent(s, factors),
      btn('History', 'nav:records', 'quiet', 'arrow'),
      'activity-slot',
    ) +
    '</div>'
  );
}
export function sustainability(s, factors) {
  const a = s.summary;
  return (
    pageTitle(t('Sustainability'), '', btn('Record a journey', 'nav:travel', 'primary', 'plus')) +
    '<div class="main-grid">' +
    card(
      t('Travel emissions'),
      '<div class="metric-value num">' +
        fmt(a.kg) +
        ' <small>kg CO₂e</small></div><div class="detail-list">' +
        detail(t('Surveyed people'), fmt(a.people, 0)) +
        detail(t('Average per surveyed person'), fmt(a.kgPerPerson) + ' kg CO₂e') +
        '</div><p class="muted">' +
        tr('Estimated kg CO₂e · surveyed journeys only') +
        '</p>',
    ) +
    card(t('Travel emissions by mode'), chart(s, factors)) +
    '</div><div class="stack section-space">' +
    card(
      t('Recent journeys'),
      recent(s, factors, 'journey'),
      btn('Activity history', 'nav:records', 'quiet', 'arrow'),
    ) +
    '</div>'
  );
}
export function eventForm(event) {
  const e = event ?? { name: '', venue: '', start: '', end: '', status: 'draft' };
  return (
    '<form class="form" id="event-form" data-edit="' +
    esc(event?.id ?? '') +
    '" data-revision="' +
    esc(event?.meta_revision ?? event?.revision ?? '') +
    '">' +
    field(t('Event name'), inp('name', 'text', e.name, 'required maxlength="100"')) +
    field(t('Venue'), inp('venue', 'text', e.venue, 'maxlength="120"')) +
    '<div class="form-grid">' +
    field(t('Start date'), inp('start', 'date', e.start)) +
    field(t('End date'), inp('end', 'date', e.end)) +
    '</div>' +
    field(
      t('Status'),
      select(
        'status',
        [
          ['draft', t('Draft')],
          ['active', t('Active')],
          ['closed', t('Closed')],
        ],
        e.status,
      ),
    ) +
    '<div class="row wrap">' +
    submit('Save event') +
    btn('Cancel', 'close-editor', 'quiet') +
    '</div></form>'
  );
}
export function eventsPage(events, current, editor, filter = '', query = '') {
  const shown = events.filter(
    (e) =>
      (!filter || e.status === filter) &&
      (e.name + ' ' + e.venue).toLowerCase().includes(query.toLowerCase()),
  );
  return (
    pageTitle(t('Events'), '', btn('Create event', 'create-event', 'primary', 'plus')) +
    '<div class="stack"><div id="event-editor">' +
    (editor
      ? card(t(editor.id ? 'Edit event' : 'Create event'), eventForm(editor.id ? editor : null))
      : '') +
    '</div><div class="filters"><input id="event-search" class="search" type="search" placeholder="' +
    tr('Search events') +
    '" aria-label="' +
    tr('Search events') +
    '" value="' +
    esc(query) +
    '">' +
    select(
      'event-status',
      [
        ['', t('All statuses')],
        ['draft', t('Draft')],
        ['active', t('Active')],
        ['closed', t('Closed')],
      ],
      filter,
      'class="select" id="event-filter" aria-label="' + tr('Status') + '"',
    ) +
    '</div><div id="event-list" class="event-list">' +
    eventCards(shown, current) +
    '</div></div>'
  );
}
export function eventCards(events, current) {
  return events.length
    ? events
        .map(
          (e) =>
            '<article class="card event-card ' +
            (e.id === current ? 'open' : '') +
            '"><div class="row between">' +
            statusBadge(e.status) +
            (e.id === current ? badge(t('Current'), 'info') : '') +
            '</div><div><h2>' +
            esc(e.name) +
            '</h2><p class="muted">' +
            esc(e.venue || t('No data')) +
            '</p></div><small>' +
            esc(
              e.start || e.end ? [e.start, e.end].filter(Boolean).join(' – ') : t('Not scheduled'),
            ) +
            '</small><div class="row wrap">' +
            btn('Open event', 'open-event', 'primary', 'arrow', 'data-id="' + esc(e.id) + '"') +
            btn('Edit', 'edit-event', '', '', 'data-id="' + esc(e.id) + '"') +
            '</div></article>',
        )
        .join('')
    : empty(t('No matching events.'));
}
function flowHistory(s) {
  const hours = new Map();
  for (const r of s.records) {
    if (r.kind !== 'count' || r.voided || !['entry', 'exit'].includes(r.source)) continue;
    const ms = Date.parse(r.created);
    if (!Number.isFinite(ms)) continue;
    const hour = Math.floor(ms / 3600000) * 3600000;
    const row = hours.get(hour) ?? { entry: 0, exit: 0 };
    row[r.source] += r.count;
    hours.set(hour, row);
  }
  const rows = [...hours].sort((a, b) => a[0] - b[0]).slice(-6);
  if (!rows.length) return empty(t('No crossing records'));
  const max = Math.max(1, ...rows.flatMap(([, r]) => [r.entry, r.exit]));
  return (
    '<div class="flow-history">' +
    rows
      .map(
        ([hour, r]) =>
          '<div class="hour-row"><small>' +
          esc(dateTime(hour)) +
          '</small><div class="hour-bars"><span>' +
          tr('Entries') +
          '</span><progress max="' +
          max +
          '" value="' +
          r.entry +
          '" aria-label="' +
          tr('Entries') +
          ' ' +
          fmt(r.entry, 0) +
          '"></progress><strong>' +
          fmt(r.entry, 0) +
          '</strong><span>' +
          tr('Exits') +
          '</span><progress max="' +
          max +
          '" value="' +
          r.exit +
          '" aria-label="' +
          tr('Exits') +
          ' ' +
          fmt(r.exit, 0) +
          '"></progress><strong>' +
          fmt(r.exit, 0) +
          '</strong></div></div>',
      )
      .join('') +
    '</div><small>' +
    tr('By recorded hour (Bangkok time). Not the original video time.') +
    '</small>'
  );
}
export function attendance(s, factors) {
  const a = s.summary;
  return (
    pageTitle(t('Footfall')) +
    closed(s) +
    '<div class="stack"><div class="main-grid">' +
    visitorFlow(s) +
    card(
      t('Record manual entries'),
      '<form class="form" id="count-form">' +
        field(
          t('Entries to add'),
          inp('count', 'number', '', 'min="1" max="100000" step="1" required placeholder="0"'),
        ) +
        '<small>' +
        tr('Manual entries are visits, not verified unique people.') +
        '</small>' +
        submit('Record attendance') +
        '</form>',
    ) +
    '</div>' +
    card(t('Recorded crossings'), flowHistory(s)) +
    '<div class="grid">' +
    card(
      t('Verified attendees'),
      '<div class="metric-value num">' +
        (a.business?.visitors ? fmt(a.business.visitors, 0) : '—') +
        '</div><small>' +
        tr(
          'Use an independently verified attendance figure. Camera counts are not automatically copied.',
        ) +
        '</small>',
      btn('Finances', 'nav:economics', 'quiet', 'arrow'),
    ) +
    card(
      t('Latest counts'),
      recent(s, factors, 'count'),
      btn('History', 'nav:count-history', 'quiet', 'arrow'),
    ) +
    '</div></div>'
  );
}
export function economics(s) {
  const b = s.summary.business,
    be = b?.breakEvenPercent;
  return (
    pageTitle(t('Finances')) +
    '<div class="stack">' +
    closed(s) +
    '<div class="grid">' +
    card(
      t('Financial overview'),
      '<div class="stack"><div><span class="label">' +
        tr('Net result') +
        '</span><div class="big-num num ' +
        (b?.net < 0 ? 'danger' : 'green') +
        '">' +
        money(b?.net) +
        '</div></div><div class="stack"><div class="row between"><strong>' +
        tr('Cost recovery') +
        '</strong><strong>' +
        esc(be == null ? '—' : fmt(be) + '%') +
        '</strong></div>' +
        (be == null
          ? ''
          : '<progress class="progress" max="100" value="' +
            Math.min(100, be) +
            '" aria-label="' +
            tr('Cost recovery') +
            '"></progress>') +
        '</div><div class="detail-list">' +
        detail(t('Revenue'), money(b?.revenue)) +
        detail(t('Cost'), money(b?.cost)) +
        detail(t('Verified attendees'), b?.visitors ? fmt(b.visitors, 0) : '—') +
        detail(t('Net / attendee'), money(b?.netPerVisitor)) +
        detail(t('Cost / attendee'), money(b?.costPerVisitor)) +
        '</div></div>',
    ) +
    card(
      t('Financial snapshot'),
      '<form class="form" id="business-form">' +
        field(
          t('Revenue (THB)'),
          inp(
            'revenue',
            'number',
            b?.revenue ?? '',
            'min="0" max="1000000000" step="0.01" required placeholder="0.00"',
          ),
        ) +
        field(
          t('Cost (THB)'),
          inp(
            'cost',
            'number',
            b?.cost ?? '',
            'min="0" max="1000000000" step="0.01" required placeholder="0.00"',
          ),
        ) +
        field(
          t('Verified attendees (0 if unknown)'),
          inp(
            'visitors',
            'number',
            b?.visitors ?? '',
            'min="0" max="10000000" step="1" required placeholder="0"',
          ),
          t(
            'Use an independently verified attendance figure. Camera counts are not automatically copied.',
          ),
        ) +
        '<label class="checkbox"><input type="checkbox" name="surveyComparable" ' +
        (b?.surveyComparable ? 'checked' : '') +
        '>' +
        tr('Survey and verified attendance refer to the same group') +
        '</label>' +
        submit('Save financial snapshot') +
        '</form>',
    ) +
    '</div></div>'
  );
}
export function legMarkup(factors, index) {
  return (
    '<div class="leg"><div class="row between"><h3>' +
    tr('Journey leg') +
    ' ' +
    index +
    '</h3>' +
    btn('Remove', 'remove-leg', 'quiet') +
    '</div><div class="form-grid">' +
    field(
      t('Transport mode'),
      select(
        'mode',
        Object.keys(factors).map((k) => [k, modeName(k, factors)]),
        'bts',
      ),
    ) +
    field(
      t('One-way distance (km)'),
      inp('km', 'number', '', 'min="0.01" max="10000" step="0.01" required placeholder="e.g. 5"'),
    ) +
    field(
      t('Trip direction'),
      select(
        'trips',
        [
          ['1', t('One way')],
          ['2', t('Same route return')],
        ],
        '1',
      ),
    ) +
    '<div class="occupancy" hidden>' +
    field(
      t('Vehicle occupancy'),
      inp(
        'occupancy',
        'number',
        '',
        'min="1" max="8" step="1" required disabled placeholder="e.g. 2"',
      ),
    ) +
    '</div></div><p class="muted factor-note"></p><label class="checkbox"><input type="checkbox" name="custom">' +
    tr('Use custom factor') +
    '</label><div class="custom-fields form-grid" hidden>' +
    field(
      t('Factor'),
      inp(
        'customFactor',
        'number',
        '',
        'min="0" max="100" step="any" required disabled placeholder="kg CO₂e"',
      ),
    ) +
    field(
      t('Source / year / boundary'),
      inp('customSource', 'text', '', 'maxlength="300" required disabled'),
    ) +
    '</div></div>'
  );
}
export function travel(s, factors) {
  return (
    pageTitle(
      t('Journeys'),
      t('One record per distinct survey group. Enter every travel segment.'),
    ) +
    '<div class="stack">' +
    closed(s) +
    '<div class="main-grid">' +
    card(
      t('Record a journey'),
      '<form class="form" id="journey-form">' +
        field(
          t('Participants in group'),
          inp('people', 'number', '1', 'min="1" max="100000" step="1" required'),
        ) +
        '<div id="legs" class="stack">' +
        legMarkup(factors, 1) +
        '</div><div class="row wrap">' +
        btn('Add leg', 'add-leg', '', 'plus') +
        submit('Save journey') +
        '</div></form>',
    ) +
    '<div class="stack">' +
    card(
      t('Journey preview'),
      '<div class="preview" aria-live="polite" id="journey-preview"><p>' +
        tr('Fill the required fields to preview.') +
        '</p></div>',
    ) +
    card(
      t('Recent journeys'),
      recent(s, factors, 'journey'),
      btn('View records', 'nav:records', 'quiet', 'arrow'),
    ) +
    card(
      t('Factor register'),
      '<p class="muted">' +
        tr('Factors are versioned with each saved journey.') +
        '</p>' +
        btn('Emission factors', 'nav:factors', 'quiet', 'arrow'),
    ) +
    '</div></div></div>'
  );
}
export function factorPage(factors) {
  return (
    pageTitle(t('Methodology'), t('Factors are versioned with each saved journey.')) +
    card(
      t('Factor register'),
      '<div class="scroll" tabindex="0" role="region" aria-label="' +
        tr('Emission factors') +
        '"><table><thead><tr>' +
        ['Mode', 'Factor', 'Unit', 'Year', 'Source', 'Limitation']
          .map((k) => '<th scope="col">' + tr(k) + '</th>')
          .join('') +
        '</tr></thead><tbody>' +
        Object.entries(factors)
          .map(
            ([m, f]) =>
              '<tr><td>' +
              esc(modeName(m, factors)) +
              '</td><td>' +
              esc(Number(f.value.toFixed(8))) +
              '</td><td>' +
              esc(f.unit) +
              '</td><td>' +
              esc(f.year) +
              '</td><td>' +
              (f.url
                ? '<a href="' +
                  esc(f.url) +
                  '" target="_blank" rel="noopener noreferrer">' +
                  esc(f.source) +
                  '</a>'
                : esc(f.source)) +
              '</td><td>' +
              esc(f.note) +
              '</td></tr>',
          )
          .join('') +
        '</tbody></table></div>',
    )
  );
}
export function cameras(s, role) {
  const command =
    'python vision/ai_node.py --video "/path/to/authorized-video.mp4" --dataset ' +
    s.dataset +
    ' --event ' +
    s.event.id +
    ' --camera camera-1 --line 0.5 --direction down';
  return (
    pageTitle(t('Cameras'), t('Line crossings measure entries/exits, not unique people.')) +
    '<div class="stack">' +
    card(t('Camera monitoring'), '<div class="stack">' + cameraSummary(s) + '</div>') +
    card(
      t('Camera status'),
      s.cameras.length
        ? '<div class="scroll" tabindex="0"><table><thead><tr>' +
            ['Camera ID', 'Status', 'Last heartbeat', 'Details']
              .map((k) => '<th scope="col">' + tr(k) + '</th>')
              .join('') +
            '</tr></thead><tbody>' +
            s.cameras
              .map((c) => {
                const [label, kind] = cameraStatus(c);
                return (
                  '<tr><td>' +
                  esc(c.id) +
                  '</td><td>' +
                  badge(label, kind) +
                  '</td><td>' +
                  esc(dateTime(c.updated)) +
                  '</td><td>' +
                  esc(c.detail) +
                  '</td></tr>'
                );
              })
              .join('') +
            '</tbody></table></div>'
        : empty(t('No cameras have reported a heartbeat.')),
    ) +
    (role === 'operator'
      ? card(
          t('Camera setup'),
          '<div class="stack"><p>' +
            tr('Monitoring only. Start the authorized video worker in your terminal.') +
            '</p><p class="muted">' +
            tr('Keep your token private. It is never saved in the browser.') +
            '</p><code id="camera-command">' +
            esc(command) +
            '</code>' +
            btn('Copy command', 'copy-camera') +
            '<p class="muted">' +
            tr('No raw frames are sent to the dashboard.') +
            '</p></div>',
        )
      : '') +
    '</div>'
  );
}
export function recordsPage(s, factors, kind = '', query = '', page = 0, countOnly = false) {
  const arr = s.records
    .filter(
      (r) =>
        (!kind || r.kind === kind) &&
        (r.id + ' ' + recordDetail(r, factors)).toLowerCase().includes(query.toLowerCase()),
    )
    .reverse();
  const per = 25,
    total = Math.max(1, Math.ceil(arr.length / per)),
    p = Math.min(page, total - 1),
    shown = arr.slice(p * per, (p + 1) * per);
  return (
    pageTitle(
      t(countOnly ? 'Count history' : 'Activity history'),
      '',
      countOnly ? '' : btn('Export records CSV', 'export-records'),
    ) +
    card(
      t('Record history'),
      '<div class="filters"><input id="record-search" class="search" type="search" value="' +
        esc(query) +
        '" placeholder="' +
        tr('Search records') +
        '" aria-label="' +
        tr('Search records') +
        '">' +
        (countOnly
          ? ''
          : select(
              'record-kind',
              [
                ['', t('All types')],
                ...['journey', 'count', 'business', 'correction'].map((k) => [k, kindName(k)]),
              ],
              kind,
              'id="record-filter" class="select" aria-label="' + tr('Type') + '"',
            )) +
        '</div><div id="record-results">' +
        recordResults(shown, factors, p, total, arr.length) +
        '</div>',
    )
  );
}
export function recordResults(shown, factors, p, total, count) {
  return (
    (shown.length
      ? '<div class="scroll" tabindex="0" role="region" aria-label="' +
        tr('Record history') +
        '"><table class="record-table"><thead><tr>' +
        ['Date / time', 'Type', 'Details', 'Record ID', 'Actions']
          .map((k) => '<th scope="col">' + tr(k) + '</th>')
          .join('') +
        '</tr></thead><tbody>' +
        shown
          .map(
            (r) =>
              '<tr><td>' +
              esc(dateTime(r.created)) +
              '</td><td>' +
              esc(kindName(r.kind)) +
              '</td><td class="' +
              (r.voided ? 'voided' : '') +
              '">' +
              esc(recordDetail(r, factors)) +
              '</td><td><code>' +
              esc(r.id) +
              '</code></td><td>' +
              (r.voided
                ? badge(t('Voided'), 'warn')
                : r.kind === 'correction'
                  ? '—'
                  : btn(
                      'Void record',
                      'void-record',
                      'quiet',
                      '',
                      'data-kind="' + esc(r.kind) + '" data-id="' + esc(r.id) + '"',
                    )) +
              '</td></tr>',
          )
          .join('') +
        '</tbody></table></div>'
      : empty(t('No matching records.'))) +
    '<div class="row between wrap"><small>' +
    fmt(count, 0) +
    ' · ' +
    (p + 1) +
    ' / ' +
    total +
    '</small><div class="row">' +
    btn('Previous', 'records-prev', 'quiet', 'back', p === 0 ? 'disabled' : '') +
    btn('Next', 'records-next', 'quiet', 'arrow', p >= total - 1 ? 'disabled' : '') +
    '</div></div>'
  );
}
const reportTable = (headers, rows) =>
  '<table class="report-table"><thead><tr>' +
  headers.map((x) => '<th scope="col">' + esc(x) + '</th>').join('') +
  '</tr></thead><tbody>' +
  rows
    .map((row) => '<tr>' + row.map((value) => '<td>' + esc(value) + '</td>').join('') + '</tr>')
    .join('') +
  '</tbody></table>';
export function reportBody(s, factors) {
  const a = s.summary,
    b = a.business;
  const coverage =
    b?.surveyComparable && b.visitors && a.people > 0 && a.people <= b.visitors
      ? fmt((a.people / b.visitors) * 100) + '%'
      : '—';
  const section = (n, title, body) =>
    '<section class="report-section"><h2>' + n + '. ' + tr(title) + '</h2>' + body + '</section>';
  const measures = (rows) => reportTable([t('Measure'), t('Value'), t('Unit')], rows);
  const observed = hasCameraData(s);
  return (
    section(
      1,
      'Attendance',
      measures([
        [t('Camera entries'), observed ? fmt(a.cameraFlow.entries, 0) : '—', t('entries')],
        [t('Camera exits'), observed ? fmt(a.cameraFlow.exits, 0) : '—', t('entries')],
        [t('Manual entries'), fmt(a.counts.manual, 0), t('entries')],
        [t('Verified attendees'), b?.visitors ? fmt(b.visitors, 0) : '—', t('people')],
      ]),
    ) +
    section(
      2,
      'Travel emissions',
      measures([
        [t('Travel emissions'), fmt(a.kg), 'kg CO₂e'],
        [t('Surveyed people'), fmt(a.people, 0), t('people')],
        [t('Average per surveyed person'), fmt(a.kgPerPerson), 'kg CO₂e'],
        [t('Survey coverage'), coverage, ''],
      ]) +
        (s.journeys.length
          ? reportTable(
              [t('Mode'), t('Distance') + ' (p-km)', t('Travel emissions') + ' (kg CO₂e)'],
              Object.entries(a.byMode)
                .filter(([, v]) => v.passengerKm > 0)
                .map(([mode, v]) => [modeName(mode, factors), fmt(v.passengerKm), fmt(v.kg)]),
            )
          : ''),
    ) +
    section(
      3,
      'Financial performance',
      measures([
        [t('Revenue'), money(b?.revenue), 'THB'],
        [t('Cost'), money(b?.cost), 'THB'],
        [t('Net result'), money(b?.net), 'THB'],
        [t('Cost recovery'), b?.breakEvenPercent == null ? '—' : fmt(b.breakEvenPercent) + '%', ''],
      ]),
    ) +
    section(
      4,
      'Journey ledger',
      s.journeys.length
        ? reportTable(
            [t('Recorded'), t('Surveyed people'), t('Details'), 'kg CO₂e'],
            s.journeys.map((j) => [
              dateTime(j.created),
              fmt(j.people, 0),
              j.legs
                .map(
                  (l) =>
                    modeName(l.mode, factors) +
                    ' ' +
                    l.km +
                    ' km × ' +
                    l.trips +
                    ' · ' +
                    Number(l.factor.value.toFixed(8)) +
                    ' kg/' +
                    l.factor.unit +
                    ' · ' +
                    l.factor.year +
                    ' · ' +
                    l.factor.source +
                    (l.factor.unit === 'vehicle-km'
                      ? ' · ' + t('Occupancy') + ' ' + l.occupancy
                      : '') +
                    (l.factor.url ? ' · ' + l.factor.url : ''),
                )
                .join(' / '),
              fmt(j.totalKg),
            ]),
          )
        : '<p>' + tr('No journeys yet.') + '</p>',
    ) +
    section(
      5,
      'Notes and limitations',
      '<p>' +
        tr('Crossing counts are not unique visitors or occupancy.') +
        ' ' +
        tr('Only compare if survey and verified attendance refer to the same group.') +
        ' ' +
        tr('Not a certified carbon inventory.') +
        ' ' +
        tr('Report includes active records only; corrections remain in the audit history.') +
        ' ' +
        tr('A dash indicates unavailable data.') +
        '</p>',
    ) +
    '<div class="report-sign"><div>' +
    tr('Prepared by') +
    ': __________________</div><div>' +
    tr('Reviewed by') +
    ': __________________</div></div>'
  );
}
export function reportDocument(s, factors, generated = new Date().toISOString()) {
  return (
    '<article class="report-paper"><header class="report-header"><small>CrowdX · ' +
    tr(
      s.dataset === 'demo'
        ? 'Synthetic demo – not actual performance'
        : 'Operator data · not independently verified',
    ) +
    '</small><h1>' +
    tr('Event performance report') +
    '</h1></header><div class="report-meta">' +
    detail(t('Event name'), s.event.name) +
    detail(t('Venue'), s.event.venue || '—') +
    detail(t('Event period'), [s.event.start, s.event.end].filter(Boolean).join(' – ') || '—') +
    detail(t('Record ID'), s.event.id + ' / r' + s.event.revision) +
    detail(t('Generated'), dateTime(generated) + ' (Asia/Bangkok)') +
    '</div>' +
    reportBody(s, factors) +
    '</article>'
  );
}
export function reports(s, factors) {
  return (
    pageTitle(
      t('Reports'),
      '',
      '<div class="row wrap">' +
        btn('Export journeys CSV', 'export-journeys') +
        btn('Print / PDF', 'print', 'primary', 'reports') +
        '</div>',
    ) + reportDocument(s, factors)
  );
}
export function settings(theme, role, dataset) {
  return (
    pageTitle(t('Settings')) +
    '<div class="grid settings-grid">' +
    card(
      t('Preferences'),
      '<div class="form">' +
        field(
          t('Appearance'),
          select(
            'theme',
            [
              ['system', t('System')],
              ['light', t('Light')],
              ['dark', t('Dark')],
            ],
            theme,
            'id="theme"',
          ),
        ) +
        field(
          t('Language'),
          select(
            'locale',
            [
              ['en', 'English'],
              ['th', 'ไทย'],
            ],
            getLang(),
            'id="locale"',
          ),
        ) +
        '<small>' +
        tr('Preferences stay on this browser. The operator token does not.') +
        '</small></div>',
    ) +
    '<div class="settings-aside">' +
    card(
      t('Workspace'),
      '<div class="stack"><p>' +
        tr('Operator data stays on your local server. Demo sessions expire after inactivity.') +
        '</p>' +
        (role === 'operator'
          ? field(
              t('Dataset'),
              select(
                'dataset',
                [
                  ['live', t('Operator data')],
                  ['demo', t('Operator Demo')],
                ],
                dataset,
                'id="dataset"',
              ),
            )
          : detail(t('Session'), t('Demo'))) +
        btn('Lock workspace', 'lock', 'danger-btn', 'lock') +
        (role === 'operator' ? btn('Camera setup', 'nav:cameras', 'quiet', 'arrow') : '') +
        '</div>',
    ) +
    card(
      t('About CrowdX'),
      '<p>CrowdX v4.0.2</p><p class="muted">' +
        tr('Travel emissions are estimates, not an entire event inventory.') +
        '</p>',
    ) +
    '</div></div>'
  );
}
