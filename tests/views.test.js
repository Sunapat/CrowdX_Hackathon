import test from 'node:test';
import assert from 'node:assert/strict';
import { createStore } from '../src/store.js';
import { FACTORS } from '../src/factors.js';
import { setLang } from '../public/i18n.js';
import * as ui from '../public/ui.js';

function usingStore(fn) {
  const db = createStore(':memory:');
  try {
    db.seed();
    fn(db);
  } finally {
    db.close();
    setLang('en');
  }
}
const kpi = (html, key) => html.match(new RegExp('data-kpi="' + key + '">([^<]*)<'))?.[1];
test('live counts stay unavailable until a camera or crossing exists; demo gets isolated illustrative counts', () =>
  usingStore((db) => {
    const live = db.state('live'),
      demo = db.state('demo');
    assert.equal(kpi(ui.overview(live, FACTORS), 'entries'), '—');
    assert.equal(kpi(ui.overview(live, FACTORS), 'exits'), '—');
    assert.equal(kpi(ui.overview(demo, FACTORS), 'entries'), '320');
    assert.equal(kpi(ui.overview(demo, FACTORS), 'exits'), '110');
    assert.equal(kpi(ui.overview(demo, FACTORS), 'manual'), '100');
    assert.deepEqual(live.summary.cameraFlow, { entries: 0, exits: 0 });
  }));
test('real directional counts and manual totals render separately in overview, footfall and report', () =>
  usingStore((db) => {
    const exit = { source: 'exit', count: 8, cameraId: 'camera-1' };
    const manual = { source: 'manual', count: 3 };
    db.add('live', 'count', 'exit', exit, exit);
    db.add('live', 'count', 'manual', manual, manual);
    const s = db.state('live');
    for (const html of [ui.overview(s, FACTORS), ui.attendance(s, FACTORS)]) {
      assert.equal(kpi(html, 'entries'), '0');
      assert.equal(kpi(html, 'exits'), '8');
      assert.equal(kpi(html, 'manual'), '3');
      assert.doesNotMatch(html, /Quick actions|Occupancy estimate/);
    }
    assert.match(ui.reportDocument(s, FACTORS), /<td>Camera exits<\/td><td>8<\/td>/);
    assert.match(ui.attendance(s, FACTORS), /By recorded hour/);
  }));
test('six primary routes plus settings, correct section context, dataset only in settings', () =>
  usingStore((db) => {
    const events = db.events('demo');
    const html = ui.shell({
      page: 'cameras',
      role: 'operator',
      dataset: 'demo',
      events,
      eventId: 'first-event',
    });
    const nav = html.match(/<nav class="desktop-nav glass"[\s\S]*?<\/nav>/)[0];
    assert.equal((nav.match(/data-nav=/g) || []).length, 6);
    assert.match(nav, /data-nav="attendance" data-primary="true" aria-current="page"/);
    assert.match(ui.sectionNav('cameras'), /data-nav="cameras" aria-current="page"/);
    assert.doesNotMatch(html, /id="dataset"/);
    assert.match(html, /Operator demo data. Never use as actual performance./);
    assert.doesNotMatch(html, /private to this temporary session/);
    const privateDemo = ui.shell({
      page: 'overview',
      role: 'demo',
      dataset: 'demo',
      events,
      eventId: 'first-event',
    });
    assert.match(privateDemo, /private to this temporary session/);
    assert.doesNotMatch(privateDemo, /Operator demo data/);
    assert.match(ui.settings('light', 'operator', 'demo'), /id="dataset"/);
    assert.doesNotMatch(ui.settings('light', 'demo', 'demo'), /id="dataset"/);
  }));
test('all routes render in both supported languages and datasets', () =>
  usingStore((db) => {
    for (const lang of ['en', 'th'])
      for (const ds of ['demo', 'live']) {
        setLang(lang);
        const s = db.state(ds);
        const list = db.events(ds);
        const views = {
          overview: ui.overview(s, FACTORS),
          events: ui.eventsPage(list, s.event.id, null),
          attendance: ui.attendance(s, FACTORS),
          cameras: ui.cameras(s, 'operator'),
          'count-history': ui.recordsPage(s, FACTORS, 'count', '', 0, true),
          sustainability: ui.sustainability(s, FACTORS),
          travel: ui.travel(s, FACTORS),
          factors: ui.factorPage(FACTORS),
          economics: ui.economics(s),
          reports: ui.reports(s, FACTORS),
          records: ui.recordsPage(s, FACTORS),
          settings: ui.settings('dark', 'operator', ds),
        };
        for (const [route, html] of Object.entries(views)) {
          assert.match(html, /<h1>/, route);
          assert.doesNotMatch(html, /undefined|NaN/);
          assert.doesNotMatch(
            ui.shell({
              page: route,
              role: 'operator',
              dataset: ds,
              events: list,
              eventId: s.event.id,
            }),
            /undefined|NaN/,
          );
        }
        assert.doesNotMatch(views['count-history'], /id="record-filter"|export-records/);
      }
  }));
test('report metadata escapes markup, demo is identified and no controls print', () =>
  usingStore((db) => {
    const s = db.state('demo');
    s.event.name = '<script>alert(1)</script>';
    const html = ui.reportDocument(s, FACTORS, '2026-12-18T05:00:00Z');
    assert.match(html, /&lt;script&gt;/);
    assert.doesNotMatch(html, /<script|<button|<input|<select/);
    assert.match(html, /Synthetic demo/);
    assert.match(html, /Prepared by/);
    assert.match(html, /Asia\/Bangkok/);
    assert.match(html, /150%/);
  }));

test('welcome and connect retain language but no duplicate theme switch; sample is unboxed text', () => {
  try {
    for (const lang of ['en', 'th']) {
      setLang(lang);
      for (const login of [false, true]) {
        const html = ui.welcome(login);
        assert.match(html, /id="welcome-language"/);
        assert.doesNotMatch(html, /toggle-theme|id="theme"/);
        assert.doesNotMatch(html, /<span class="badge">/);
        if (!login) assert.match(html, /<small class="sample-label">[^<]+<\/small>/);
      }
    }
  } finally {
    setLang('en');
  }
});

test('native dropdown retains values, accessible label and one decorative chevron', () => {
  const html = ui.select(
    'choice',
    [
      ['x', '<Choice>'],
      ['y', 'Next'],
    ],
    'x',
    'id="choice" aria-label="Choice"',
  );
  assert.match(
    html,
    /^<span class="select-control"><select name="choice" id="choice" aria-label="Choice">/,
  );
  assert.match(html, /<option value="x" selected>&lt;Choice&gt;<\/option>/);
  assert.match(html, /<\/select><span class="select-chevron" aria-hidden="true">/);
  assert.equal((html.match(/<select\b/g) || []).length, 1);
  assert.doesNotMatch(html, /<button|role="combobox"|tabindex=/);
});

test('settings place theme and language under distinct preferences heading', () => {
  try {
    for (const lang of ['en', 'th']) {
      setLang(lang);
      const html = ui.settings('dark', 'operator', 'live');
      assert.match(html, /<h2>(Preferences|การตั้งค่าส่วนตัว)<\/h2>/);
      assert.equal((html.match(/id="theme"/g) || []).length, 1);
      assert.equal((html.match(/id="locale"/g) || []).length, 1);
      assert.equal((html.match(/id="dataset"/g) || []).length, 1);
      assert.match(html, /<option value="dark" selected>/);
    }
  } finally {
    setLang('en');
  }
});

test('every dropdown in shared routes and form templates uses the same native control wrapper', () =>
  usingStore((db) => {
    const s = db.state('demo');
    const views = [
      ui.welcome(),
      ui.welcome(true),
      ui.settings('system', 'operator', 'demo'),
      ui.eventsPage(db.events('demo'), s.event.id, null),
      ui.eventForm(null),
      ui.travel(s, FACTORS),
      ui.legMarkup(FACTORS, 1),
      ui.recordsPage(s, FACTORS),
    ];
    for (const html of views) {
      const selects = (html.match(/<select\b/g) || []).length;
      assert.ok(selects > 0);
      assert.equal((html.match(/class="select-control"/g) || []).length, selects);
      assert.equal(
        (html.match(/class="select-chevron" aria-hidden="true"/g) || []).length,
        selects,
      );
    }
  }));
