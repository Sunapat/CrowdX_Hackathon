import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { createApp } from '../server.js';
import { createStore } from '../src/store.js';
import { journey, eventInput } from '../src/domain.js';
import * as ui from '../public/ui.js';
import { setLang } from '../public/i18n.js';
import { FACTORS } from '../src/factors.js';

const operator = 'test-only-operator-123456789';
const event = {
  name: 'Test event',
  venue: 'Sample',
  start: '2027-01-01',
  end: '2027-01-02',
  status: 'active',
};
async function withApp(fn, dbPath = ':memory:') {
  const { server } = createApp({ dbPath, token: operator });
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  const base = 'http://127.0.0.1:' + server.address().port;
  const call = (url, body, token = operator, extra = {}) =>
    fetch(base + url, {
      method: body === undefined ? 'GET' : 'POST',
      headers: {
        ...(token ? { Authorization: 'Bearer ' + token } : {}),
        ...(body !== undefined ? { 'Content-Type': 'application/json' } : {}),
        ...extra,
      },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
  try {
    await fn(call);
  } finally {
    await new Promise((r) => server.close(r));
  }
}
const read = async (call, ds = 'live', ev = 'first-event', token = operator) =>
  await (await call('/api/data?dataset=' + ds + '&event=' + ev, undefined, token)).json();
test('reject array transport mode that previously broke the ledger', async () =>
  withApp(async (call) => {
    const r = await call('/api/journeys', {
      dataset: 'live',
      eventId: 'first-event',
      id: 'invalid',
      people: 1,
      legs: [{ mode: ['bts'], km: 5, trips: 1 }],
    });
    assert.equal(r.status, 400);
    assert.equal((await read(call)).journeys.length, 0);
  }));
test('anonymous demos are separate and live access is forbidden', async () =>
  withApp(async (call) => {
    const d1 = (await (await call('/api/demo', {}, '')).json()).token;
    const d2 = (await (await call('/api/demo', {}, '')).json()).token;
    assert.notEqual(d1, d2);
    assert.equal((await call('/api/data?dataset=live', undefined, d1)).status, 403);
    assert.equal(
      (
        await call(
          '/api/update',
          { dataset: 'demo', eventId: 'first-event', id: 'x', source: 'manual', count: 7 },
          d1,
        )
      ).status,
      201,
    );
    assert.equal((await read(call, 'demo', 'first-event', d1)).summary.counts.manual, 107);
    assert.equal((await read(call, 'demo', 'first-event', d2)).summary.counts.manual, 100);
    assert.equal((await read(call, 'demo')).summary.counts.manual, 100);
    assert.equal(
      (await call('/api/cameras', { dataset: 'demo', cameraId: 'cam', status: 'online' }, d1))
        .status,
      403,
    );
    await call('/api/logout', {}, d1);
    assert.equal((await call('/api/data?dataset=demo', undefined, d1)).status, 401);
  }));
test('multiple events have independent idempotent records and read scopes', async () =>
  withApp(async (call) => {
    assert.equal(
      (await call('/api/events', { dataset: 'live', id: 'another', ...event })).status,
      201,
    );
    assert.equal(
      (await call('/api/events', { dataset: 'live', id: 'another', ...event })).status,
      200,
    );
    for (const [eventId, count] of [
      ['first-event', 3],
      ['another', 9],
    ]) {
      assert.equal(
        (
          await call('/api/update', {
            dataset: 'live',
            eventId,
            id: 'same',
            source: 'manual',
            count,
          })
        ).status,
        201,
      );
    }
    assert.equal((await read(call)).summary.counts.manual, 3);
    assert.equal((await read(call, 'live', 'another')).summary.counts.manual, 9);
    assert.equal((await call('/api/data?dataset=demo&event=another')).status, 404);
  }));
test('invalid event dates and concurrent metadata edits rejected', async () =>
  withApp(async (call) => {
    assert.throws(() => eventInput({ ...event, start: '2027-02-30' }));
    assert.throws(() => eventInput({ ...event, end: '2026-12-31' }));
    await call('/api/events', { dataset: 'live', id: 'new', ...event });
    const payload = { dataset: 'live', eventId: 'new', ...event, name: 'Updated', revision: 0 };
    assert.equal((await call('/api/event-settings', payload)).status, 200);
    assert.equal((await call('/api/event-settings', payload)).status, 200);
    assert.equal(
      (await call('/api/event-settings', { ...payload, name: 'Conflicting' })).status,
      409,
    );
    const s = await read(call, 'live', 'new');
    assert.equal(s.event.name, 'Updated');
  }));
test('heartbeat does not conflict with metadata edit revision', async () =>
  withApp(async (call) => {
    const s = await read(call);
    assert.equal(
      (
        await call('/api/cameras', {
          dataset: 'live',
          eventId: 'first-event',
          cameraId: 'cam-1',
          status: 'online',
          detail: 'counting',
        })
      ).status,
      200,
    );
    assert.equal(
      (
        await call('/api/event-settings', {
          dataset: 'live',
          eventId: 'first-event',
          ...event,
          revision: s.event.meta_revision,
        })
      ).status,
      200,
    );
  }));
test('closed event prevents new writes, retry of prior write works and reopen restores writes', async () =>
  withApp(async (call) => {
    const body = { dataset: 'live', eventId: 'first-event', id: 'one', source: 'manual', count: 3 };
    await call('/api/update', body);
    await call('/api/event-settings', {
      dataset: 'live',
      eventId: 'first-event',
      ...event,
      status: 'closed',
      revision: 0,
    });
    assert.equal((await call('/api/update', { ...body, id: 'two' })).status, 409);
    assert.equal((await call('/api/update', body)).status, 200);
    assert.equal(
      (
        await call('/api/event-settings', {
          dataset: 'live',
          eventId: 'first-event',
          ...event,
          revision: 1,
        })
      ).status,
      200,
    );
    assert.equal((await call('/api/update', { ...body, id: 'two' })).status, 201);
  }));
test('void correction retains original record, excludes totals and is replay-safe', async () =>
  withApp(async (call) => {
    await call('/api/update', {
      dataset: 'live',
      eventId: 'first-event',
      id: 'bad',
      source: 'manual',
      count: 50,
    });
    const correction = {
      dataset: 'live',
      eventId: 'first-event',
      id: 'void1',
      kind: 'count',
      targetId: 'bad',
      reason: 'Mistaken entry',
    };
    assert.equal((await call('/api/corrections', correction)).status, 201);
    assert.equal((await call('/api/corrections', correction)).status, 200);
    assert.equal((await call('/api/corrections', { ...correction, id: 'void2' })).status, 409);
    const s = await read(call);
    assert.equal(s.summary.counts.manual, 0);
    assert.equal(s.records.find((r) => r.id === 'bad').voided, true);
    assert.equal(s.corrections[0].reason, 'Mistaken entry');
  }));
test('financial and journey corrections restore prior snapshot and unknown emissions', async () =>
  withApp(async (call) => {
    const base = { dataset: 'live', eventId: 'first-event' };
    for (const [id, revenue] of [
      ['f1', 200],
      ['f2', 300],
    ])
      await call('/api/business', { ...base, id, revenue, cost: 100, visitors: 10 });
    await call('/api/journeys', {
      ...base,
      id: 'j1',
      people: 2,
      legs: [{ mode: 'walk', km: 1, trips: 1 }],
    });
    assert.equal((await read(call)).summary.kg, 0);
    for (const [kind, targetId] of [
      ['business', 'f2'],
      ['journey', 'j1'],
    ])
      await call('/api/corrections', {
        ...base,
        id: 'void-' + targetId,
        kind,
        targetId,
        reason: 'Wrong record',
      });
    const s = await read(call);
    assert.equal(s.summary.business.net, 100);
    assert.equal(s.summary.kg, null);
  }));
test('crossings remain separate from unique visitor estimates and camera status persists', async () =>
  withApp(async (call) => {
    const base = { dataset: 'live', eventId: 'first-event', cameraId: 'cam-1' };
    assert.equal(
      (await call('/api/update', { ...base, id: 'e', source: 'entry', count: 5 })).status,
      201,
    );
    assert.equal(
      (await call('/api/update', { ...base, id: 'x', source: 'exit', count: 3 })).status,
      201,
    );
    await call('/api/cameras', { ...base, status: 'online', detail: 'active' });
    const s = await read(call);
    assert.deepEqual(s.summary.cameraFlow, { entries: 5, exits: 3 });
    assert.deepEqual(s.summary.counts, { manual: 0, vision: 0 });
    assert.equal(s.summary.business, null);
    assert.equal(s.cameras[0].status, 'online');
    assert.equal(
      ui.cameraStatus(s.cameras[0], Date.parse(s.cameras[0].updated) + 21000)[0],
      'Stale / offline',
    );
  }));
test('legacy v2 database migrates once and preserves v2 records', async () => {
  const d = mkdtempSync(join(tmpdir(), 'cxv2-')),
    path = join(d, 'legacy.sqlite');
  try {
    const db = new DatabaseSync(path);
    db.exec(
      'CREATE TABLE records(dataset TEXT,kind TEXT,id TEXT,input TEXT,payload TEXT,created TEXT,PRIMARY KEY(dataset,kind,id))',
    );
    const input = { source: 'manual', count: 42 };
    db.prepare('INSERT INTO records VALUES(?,?,?,?,?,?)').run(
      'live',
      'count',
      'legacy',
      JSON.stringify(input),
      JSON.stringify(input),
      '2026-01-01T00:00:00Z',
    );
    db.close();
    await withApp(async (call) => {
      assert.equal((await read(call)).summary.counts.manual, 42);
    }, path);
    await withApp(async (call) => {
      assert.equal((await read(call)).records.length, 1);
    }, path);
    const old = new DatabaseSync(path);
    assert.equal(old.prepare('SELECT count(*) AS n FROM records').get().n, 1);
    old.close();
  } finally {
    rmSync(d, { recursive: true, force: true });
  }
});
test('oversized requests and cross-origin writes blocked', async () =>
  withApp(async (call) => {
    assert.equal(
      (await call('/api/events', { dataset: 'live', id: 'large', name: 'a'.repeat(33000) })).status,
      413,
    );
    assert.equal((await call('/api/demo', {}, '', { Origin: 'https://example.com' })).status, 403);
  }));
test('all view functions render real seed state and escape user-provided strings', () => {
  const store = createStore(':memory:');
  try {
    store.seed();
    const s = store.state('demo');
    const role = 'demo';
    const views = [
      ui.welcome(),
      ui.welcome(true),
      ui.shell({
        page: 'overview',
        role,
        dataset: 'demo',
        events: store.events('demo'),
        eventId: 'first-event',
      }),
      ui.overview(s, FACTORS),
      ui.eventsPage(store.events('demo'), 'first-event', null),
      ui.attendance(s, FACTORS),
      ui.economics(s),
      ui.travel(s, FACTORS),
      ui.factorPage(FACTORS),
      ui.cameras(s, role),
      ui.recordsPage(s, FACTORS),
      ui.reports(s, FACTORS),
      ui.settings('system', role, 'demo'),
    ];
    for (const html of views) {
      assert.equal(typeof html, 'string');
      assert.ok(html.length > 100);
      assert.ok(!html.includes('undefined'));
      assert.ok(!html.includes('NaN'));
    }
    assert.match(views[3], /93\.75/);
    assert.match(views[3], /150%/);
    s.event.name = '<img src=x onerror=alert(1)>';
    assert.ok(ui.reportDocument(s, FACTORS).includes('&lt;img'));
    assert.ok(!ui.reportDocument(s, FACTORS).includes('<img src=x'));
    setLang('th');
    assert.match(ui.overview(s, FACTORS), /การเข้าและออก/);
    setLang('en');
  } finally {
    store.close();
  }
});
test('same shared journey function produces deterministic preview & backend values', () => {
  const j = journey({
    people: 10,
    legs: [
      { mode: 'bts', km: 5, trips: 2 },
      { mode: 'bus_diesel', km: 3, trips: 1, occupancy: 20 },
    ],
  });
  assert.ok(Math.abs(j.totalKg - 4.863421052631579) < 1e-9);
});
test('survey coverage requires an explicit comparable denominator', async () =>
  withApp(async (call) => {
    const base = { dataset: 'live', eventId: 'first-event' };
    await call('/api/journeys', {
      ...base,
      id: 'j',
      people: 2,
      legs: [{ mode: 'bts', km: 3, trips: 1 }],
    });
    await call('/api/business', { ...base, id: 'f1', revenue: 50, cost: 20, visitors: 10 });
    let s = await read(call);
    assert.equal(s.summary.business.surveyComparable, false);
    const hidden = ui.reportBody(s, FACTORS);
    assert.doesNotMatch(hidden, />20%<\/td>/);
    await call('/api/business', {
      ...base,
      id: 'f2',
      revenue: 50,
      cost: 20,
      visitors: 10,
      surveyComparable: true,
    });
    s = await read(call);
    assert.equal(s.summary.business.surveyComparable, true);
    assert.match(ui.reportBody(s, FACTORS), />20%<\/td>/);
  }));
test('primary light/dark text palette reaches 4.5:1 contrast', () => {
  const lum = (hex) => {
    const a = hex
      .match(/.{2}/g)
      .map((v) => parseInt(v, 16) / 255)
      .map((v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
    return 0.2126 * a[0] + 0.7152 * a[1] + 0.0722 * a[2];
  };
  const contrast = (a, b) => {
    const values = [lum(a), lum(b)].sort((x, y) => y - x);
    return (values[0] + 0.05) / (values[1] + 0.05);
  };
  for (const [a, b] of [
    ['172923', 'ffffff'],
    ['4d6058', 'ffffff'],
    ['215643', 'ffffff'],
    ['eef4ef', '22312b'],
    ['b5c6bc', '22312b'],
    ['122b20', 'b1dcc2'],
    ['1d1d1f', 'ffffff'],
    ['555f59', 'ffffff'],
    ['245840', 'e7f1e9'],
    ['ffffff', '245840'],
    ['eef3ef', '1d2420'],
    ['b0beb5', '1d2420'],
    ['a0d4ae', '2b4735'],
    ['a6272d', 'fbe9e8'],
    ['805115', 'fcf1dc'],
  ])
    assert.ok(contrast(a, b) >= 4.5, a + ' / ' + b);
});
test('display rounds a half-decimal result consistently without changing stored value', () => {
  const j = journey({
    people: 2,
    legs: [
      { mode: 'bts', km: 10, trips: 2 },
      { mode: 'bus', km: 5, trips: 1 },
    ],
  });
  assert.equal(ui.fmt(j.totalKg, 3), '2.384');
  assert.equal(ui.fmt(null), '—');
  assert.equal(ui.fmt(0), '0');
});
