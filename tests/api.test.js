import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import http from 'node:http';
import { join } from 'node:path';
import { createApp } from '../server.js';
const token = 'test-token-12345678901234567890';
async function start(dbPath = ':memory:', seed = true) {
  const { server } = createApp({ dbPath, token, seed });
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  const base = `http://127.0.0.1:${server.address().port}`;
  return {
    get: (path, auth = true) =>
      fetch(base + path, { headers: auth ? { Authorization: `Bearer ${token}` } : {} }),
    post: (path, body, auth = true) =>
      fetch(base + path, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(auth ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify(body),
      }),
    raw: (path, opts) => fetch(base + path, opts),
    close: () => new Promise((r) => server.close(r)),
  };
}
const count = { dataset: 'live', id: 'a', source: 'vision', count: 5 };
async function run(fn) {
  const a = await start();
  try {
    await fn(a);
  } finally {
    await a.close();
  }
}
test('dashboard served and hardened headers present', () =>
  run(async (a) => {
    const r = await a.get('/', false);
    assert.equal(r.status, 200);
    assert.match(await r.text(), /CrowdX/);
    assert.match(r.headers.get('content-security-policy'), /script-src 'self'/);
    assert.equal((await a.get('/server.js')).status, 404);
  }));
test('health and factors public, records protected', () =>
  run(async (a) => {
    assert.equal((await a.get('/api/health', false)).status, 200);
    assert.equal((await a.get('/api/factors', false)).status, 200);
    assert.equal((await a.get('/api/data', false)).status, 401);
    assert.equal((await a.post('/api/update', count, false)).status, 401);
  }));
test('demo and live isolated', () =>
  run(async (a) => {
    const demo = await (await a.get('/api/data?dataset=demo')).json();
    const live = await (await a.get('/api/data?dataset=live')).json();
    assert.equal(demo.summary.people, 80);
    assert.equal(live.summary.people, 0);
    assert.equal(live.summary.kg, null);
  }));
test('idempotent count and conflicting payload', () =>
  run(async (a) => {
    assert.equal((await a.post('/api/update', count)).status, 201);
    assert.equal((await a.post('/api/update', count)).status, 200);
    assert.equal((await a.post('/api/update', { ...count, count: 6 })).status, 409);
    const s = await (await a.get('/api/data?dataset=live')).json();
    assert.equal(s.summary.counts.vision, 5);
    assert.equal(s.summary.counts.manual, 0);
  }));
test('reject bad counts and invalid dataset', () =>
  run(async (a) => {
    for (const x of [-1, 0, 1.5, '3', null]) {
      assert.equal((await a.post('/api/update', { ...count, count: x })).status, 400);
    }
    assert.equal((await a.post('/api/update', { ...count, dataset: 'wrong' })).status, 400);
  }));
test('journey validates and stores factor snapshot', () =>
  run(async (a) => {
    const b = { dataset: 'live', id: 'j', people: 2, legs: [{ mode: 'bts', km: 10, trips: 2 }] };
    assert.equal((await a.post('/api/journeys', b)).status, 201);
    const s = await (await a.get('/api/data?dataset=live')).json();
    assert.equal(s.journeys[0].legs[0].factor.value, 0.03421);
    assert.ok(Math.abs(s.summary.kg - 1.3684) < 1e-9);
    assert.equal(s.summary.people, 2);
  }));
test('finance latest snapshot and zero denominator', () =>
  run(async (a) => {
    for (const [id, revenue] of [
      ['z', 100],
      ['a', 200],
    ]) {
      assert.equal(
        (await a.post('/api/business', { dataset: 'live', id, revenue, cost: 30, visitors: 0 }))
          .status,
        201,
      );
    }
    const s = await (await a.get('/api/data?dataset=live')).json();
    assert.equal(s.summary.business.net, 170);
    assert.equal(s.summary.business.netPerVisitor, null);
  }));
test('bad JSON and content type', () =>
  run(async (a) => {
    const headers = { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' };
    assert.equal((await a.raw('/api/update', { method: 'POST', headers, body: '{' })).status, 400);
    assert.equal(
      (
        await a.raw('/api/update', {
          method: 'POST',
          headers: { Authorization: `Bearer ${token}` },
          body: 'x',
        })
      ).status,
      415,
    );
  }));
test('SQLite survives restart and seed is idempotent', async () => {
  const d = mkdtempSync(join(tmpdir(), 'crowdx-'));
  const db = join(d, 'test.sqlite');
  let a;
  try {
    a = await start(db);
    await a.post('/api/update', count);
    await a.close();
    a = await start(db);
    const live = await (await a.get('/api/data?dataset=live')).json();
    const demo = await (await a.get('/api/data?dataset=demo')).json();
    assert.equal(live.summary.counts.vision, 5);
    assert.equal(demo.summary.people, 80);
  } finally {
    if (a) {
      await a.close();
    }
    rmSync(d, { recursive: true, force: true });
  }
});
test('unchanged data returns 304, changed data returns 200', () =>
  run(async (a) => {
    const url = '/api/data?dataset=live';
    const tag = (await a.get(url)).headers.get('etag');
    const again = () =>
      a.raw(url, { headers: { Authorization: `Bearer ${token}`, 'If-None-Match': tag } });
    assert.equal((await again()).status, 304);
    await a.post('/api/update', count);
    assert.equal((await again()).status, 200);
  }));

async function startPublic(allowedHosts = ['demo.example.com']) {
  const { server } = createApp({ token, publicDemo: true, allowedHosts });
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  const port = server.address().port;
  const call = (path, { host = 'demo.example.com', ...opts } = {}) =>
    new Promise((resolve, reject) => {
      const body = opts.body === undefined ? undefined : JSON.stringify(opts.body);
      const req = http.request(
        {
          host: '127.0.0.1',
          port,
          path,
          method: opts.method || 'GET',
          headers: {
            Host: host,
            ...(body ? { 'Content-Type': 'application/json' } : {}),
            ...(opts.headers || {}),
          },
        },
        (res) => {
          let data = '';
          res.on('data', (c) => (data += c));
          res.on('end', () => resolve({ status: res.statusCode, text: data }));
        },
      );
      req.on('error', reject);
      req.end(body);
    });
  return { call, close: () => new Promise((r) => server.close(r)) };
}
test('public demo requires allowed hosts', () => {
  assert.throws(() => createApp({ dbPath: ':memory:', token, publicDemo: true }), /ALLOWED_HOSTS/);
});
test('public demo: demo session works, operator token and unknown hosts are refused', async () => {
  const a = await startPublic();
  try {
    assert.equal((await a.call('/api/health')).status, 200);
    assert.equal((await a.call('/api/health', { host: 'evil.example.net' })).status, 200);
    assert.equal((await a.call('/', { host: 'evil.example.net' })).status, 403);
    const operator = await a.call('/api/data?dataset=live', {
      headers: { Authorization: `Bearer ${token}` },
    });
    assert.equal(operator.status, 401);
    const made = await a.call('/api/demo', { method: 'POST', body: {} });
    assert.equal(made.status, 201);
    const demoToken = JSON.parse(made.text).token;
    const auth = { Authorization: `Bearer ${demoToken}` };
    assert.equal((await a.call('/api/data?dataset=demo', { headers: auth })).status, 200);
    assert.equal((await a.call('/api/data?dataset=live', { headers: auth })).status, 403);
    const camera = await a.call('/api/cameras', {
      method: 'POST',
      headers: auth,
      body: { dataset: 'demo', status: 'online', cameraId: 'camera-1' },
    });
    assert.equal(camera.status, 403);
    const crossOrigin = await a.call('/api/demo', {
      method: 'POST',
      headers: { Origin: 'https://evil.example.net' },
      body: {},
    });
    assert.equal(crossOrigin.status, 403);
  } finally {
    await a.close();
  }
});
