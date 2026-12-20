import { createHash, randomBytes, timingSafeEqual } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  InputError,
  business,
  dataset,
  eventInput,
  id,
  journey,
  number,
  text,
} from './src/domain.js';
import { FACTORS } from './src/factors.js';
import { createStore } from './src/store.js';

const ROOT = dirname(fileURLToPath(import.meta.url));

const MAX_BODY_BYTES = 32 * 1024;
const MAX_COUNT = 100_000;
const DEMO_TTL_MS = 45 * 60 * 1000;
const DEMO_PRUNE_INTERVAL_MS = 60 * 1000;
const MAX_DEMO_SESSIONS = 24;
const MAX_DEMO_EVENTS = 12;
const MAX_DEMO_RECORDS = 2000;
const REQUEST_TIMEOUT_MS = 15_000;
const HEADERS_TIMEOUT_MS = 10_000;

const ASSETS = {
  '/': ['public/index.html', 'text/html'],
  '/app.js': ['public/app.js', 'text/javascript'],
  '/ui.js': ['public/ui.js', 'text/javascript'],
  '/i18n.js': ['public/i18n.js', 'text/javascript'],
  '/styles.css': ['public/styles.css', 'text/css'],
  '/domain.js': ['src/domain.js', 'text/javascript'],
  '/factors.js': ['src/factors.js', 'text/javascript'],
  '/favicon.svg': ['public/favicon.svg', 'image/svg+xml'],
};

const SECURITY_HEADERS = {
  'X-Content-Type-Options': 'nosniff',
  'Referrer-Policy': 'no-referrer',
  'X-Frame-Options': 'DENY',
  'Cache-Control': 'no-store',
  'Content-Security-Policy':
    "default-src 'self'; script-src 'self'; style-src 'self'; img-src 'self' data:; " +
    "object-src 'none'; frame-ancestors 'none'; base-uri 'none'; form-action 'self'",
};

const LOOPBACK_HOST = /^(?:127\.0\.0\.1|localhost|\[::1\])(?::\d+)?$/i;

function sendJson(res, status, value) {
  res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8' });
  res.end(JSON.stringify(value));
}

/** Compares two strings in constant time. */
function safeEqual(a, b) {
  const left = Buffer.from(a);
  const right = Buffer.from(b);
  return left.length === right.length && timingSafeEqual(left, right);
}

/** Reads a JSON object body up to the size limit. */
async function readJsonBody(req) {
  if (!/^application\/json(?:;|$)/i.test(req.headers['content-type'] || '')) {
    throw new InputError('Content-Type must be application/json', 415);
  }
  if (Number(req.headers['content-length']) > MAX_BODY_BYTES) {
    req.resume();
    throw new InputError('Request too large', 413);
  }

  const chunks = [];
  let size = 0;
  for await (const chunk of req) {
    size += chunk.length;
    if (size <= MAX_BODY_BYTES) chunks.push(chunk);
  }
  if (size > MAX_BODY_BYTES) throw new InputError('Request too large', 413);

  try {
    const body = JSON.parse(Buffer.concat(chunks));
    if (body && typeof body === 'object' && !Array.isArray(body)) return body;
  } catch {}
  throw new InputError('Invalid JSON object');
}

function entityTag(value) {
  return `"${createHash('sha256').update(value).digest('base64url')}"`;
}

/** Replies 304 when the client already has this revision, otherwise builds the body. */
function respondWithEtag(req, res, tag, buildBody) {
  res.setHeader('ETag', tag);
  if (req.headers['if-none-match'] === tag) {
    res.writeHead(304);
    return res.end();
  }
  return sendJson(res, 200, buildBody());
}

const RECORD_WRITERS = {
  '/api/journeys': (body) => {
    const input = { people: body.people, legs: body.legs };
    return { kind: 'journey', input, payload: journey(input) };
  },
  '/api/business': (body) => {
    const input = { revenue: body.revenue, cost: body.cost, visitors: body.visitors };
    if (body.surveyComparable !== undefined) input.surveyComparable = body.surveyComparable;
    return { kind: 'business', input, payload: business(input) };
  },
  '/api/update': (body) => {
    if (!['manual', 'vision', 'entry', 'exit'].includes(body.source)) {
      throw new InputError('Unsupported count source');
    }
    const input = { source: body.source, count: number(body.count, 'count', 1, MAX_COUNT, true) };
    if (body.cameraId !== undefined) input.cameraId = id(body.cameraId);
    if (['entry', 'exit'].includes(body.source) && !input.cameraId) {
      throw new InputError('Camera ID required for crossing counts');
    }
    return { kind: 'count', input, payload: input };
  },
  '/api/corrections': (body) => {
    if (!['count', 'business', 'journey'].includes(body.kind)) {
      throw new InputError('Unsupported correction kind');
    }
    const input = {
      kind: body.kind,
      targetId: id(body.targetId),
      reason: text(body.reason, 'correction reason', 200),
    };
    return { kind: 'correction', input, payload: input };
  },
};

const OTHER_POST_ROUTES = ['/api/events', '/api/event-settings', '/api/cameras'];
const CAMERA_STATUSES = ['online', 'reconnecting', 'stopped', 'error'];

/** Creates the HTTP server and returns { server, token } without listening. */
export function createApp({
  dbPath = resolve(ROOT, 'data/crowdx.sqlite'),
  token = randomBytes(24).toString('hex'),
  seed = true,
  publicDemo = false,
  allowedHosts = [],
} = {}) {
  if (typeof token !== 'string' || token.length < 24) {
    throw Error('CROWDX_TOKEN must contain at least 24 characters');
  }

  if (publicDemo && !allowedHosts.length) {
    throw Error('CROWDX_ALLOWED_HOSTS is required for the public demo');
  }
  const hosts = new Set(allowedHosts.map((host) => host.toLowerCase()));
  const operatorStore = createStore(publicDemo ? ':memory:' : dbPath);
  if (seed) {
    operatorStore.seed();
  } else {
    operatorStore.ensureDefault('demo');
    operatorStore.ensureDefault('live');
  }

  const demoSessions = new Map();

  function pruneExpiredDemos() {
    for (const [key, session] of demoSessions) {
      if (Date.now() - session.lastSeen > DEMO_TTL_MS) {
        session.store.close();
        demoSessions.delete(key);
      }
    }
  }
  const pruneTimer = setInterval(pruneExpiredDemos, DEMO_PRUNE_INTERVAL_MS);
  pruneTimer.unref();

  /** Resolves the caller to a store and role, or throws 401. */
  function authenticate(req) {
    const header = req.headers.authorization || '';
    if (!publicDemo && safeEqual(header, `Bearer ${token}`)) {
      return { store: operatorStore, role: 'operator' };
    }

    pruneExpiredDemos();
    const key = header.startsWith('Bearer ') ? header.slice('Bearer '.length) : '';
    const session = demoSessions.get(key);
    if (session) {
      session.lastSeen = Date.now();
      return { store: session.store, role: 'demo' };
    }
    throw new InputError('Session expired or invalid operator token', 401);
  }

  async function createDemoSession(req, res) {
    await readJsonBody(req);
    pruneExpiredDemos();
    if (demoSessions.size >= MAX_DEMO_SESSIONS) {
      throw new InputError('Demo capacity reached. Try later.', 429);
    }
    const key = randomBytes(24).toString('hex');
    const store = createStore(':memory:');
    store.seed();
    demoSessions.set(key, { store, lastSeen: Date.now() });
    return sendJson(res, 201, { token: key, role: 'demo', expiresInSeconds: DEMO_TTL_MS / 1000 });
  }

  async function handlePost(req, res, pathname, { store, role }) {
    const body = await readJsonBody(req);
    const datasetName = dataset(body.dataset);
    if (role === 'demo' && datasetName !== 'demo') {
      throw new InputError('Demo cannot access live data', 403);
    }

    if (pathname === '/api/events') {
      if (role === 'demo' && store.events(datasetName).length >= MAX_DEMO_EVENTS) {
        throw new InputError('Demo event limit reached', 409);
      }
      const result = store.createEvent(datasetName, id(body.id), eventInput(body));
      return sendJson(res, result.duplicate ? 200 : 201, result);
    }

    const eventId = id(body.eventId || 'first-event');

    if (pathname === '/api/event-settings') {
      const revision = number(body.revision, 'revision', 0, Number.MAX_SAFE_INTEGER, true);
      return sendJson(
        res,
        200,
        store.updateEvent(datasetName, eventId, eventInput(body), revision),
      );
    }

    if (pathname === '/api/cameras') {
      if (role !== 'operator') {
        throw new InputError('Camera connection requires operator access', 403);
      }
      if (!CAMERA_STATUSES.includes(body.status)) throw new InputError('Invalid camera status');
      const detail = body.detail ? text(body.detail, 'status detail', 120) : '';
      return sendJson(
        res,
        200,
        store.heartbeat(datasetName, eventId, id(body.cameraId), body.status, detail),
      );
    }

    const recordId = id(body.id);
    const { kind, input, payload } = RECORD_WRITERS[pathname](body);
    if (role === 'demo' && kind === 'count' && input.source !== 'manual') {
      throw new InputError('Camera writes require operator access', 403);
    }
    if (role === 'demo' && store.rows(datasetName, eventId).length >= MAX_DEMO_RECORDS) {
      throw new InputError('Demo record limit reached', 409);
    }
    const result = store.add(datasetName, kind, recordId, input, payload, eventId);
    return sendJson(res, result.duplicate ? 200 : 201, result);
  }

  async function handleRequest(req, res) {
    const host = req.headers.host || '';
    if (publicDemo && req.method === 'GET' && req.url === '/api/health') {
      return sendJson(res, 200, { status: 'ok' });
    }
    if (publicDemo) {
      if (!hosts.has(host.toLowerCase().replace(/:\d+$/, ''))) {
        throw new InputError('Unknown host', 403);
      }
      const origins = [`https://${host}`, `http://${host}`];
      if (req.headers.origin && !origins.includes(req.headers.origin)) {
        throw new InputError('Cross-origin requests are not allowed', 403);
      }
    } else {
      if (!LOOPBACK_HOST.test(host)) throw new InputError('Use the local loopback address', 403);
      if (req.headers.origin && req.headers.origin !== `http://${host}`) {
        throw new InputError('Cross-origin requests are not allowed', 403);
      }
    }

    const { pathname, searchParams } = new URL(req.url, 'http://localhost');
    const isGet = req.method === 'GET';
    const isPost = req.method === 'POST';

    if (isGet && Object.hasOwn(ASSETS, pathname)) {
      const [file, contentType] = ASSETS[pathname];
      res.writeHead(200, { 'Content-Type': `${contentType}; charset=utf-8` });
      return res.end(await readFile(resolve(ROOT, file)));
    }
    if (isGet && pathname === '/api/health') return sendJson(res, 200, { status: 'ok' });
    if (isGet && pathname === '/api/factors') return sendJson(res, 200, FACTORS);
    if (isPost && pathname === '/api/demo') return createDemoSession(req, res);
    if (!pathname.startsWith('/api/')) return sendJson(res, 404, { error: 'Not found' });

    const session = authenticate(req);
    const { store, role } = session;
    const requireDataset = (name) => {
      const datasetName = dataset(name);
      if (role === 'demo' && datasetName !== 'demo') {
        throw new InputError('Demo cannot access live data', 403);
      }
      return datasetName;
    };

    if (isGet && pathname === '/api/session') return sendJson(res, 200, { role });

    if (isPost && pathname === '/api/logout') {
      await readJsonBody(req);
      if (role === 'demo') {
        demoSessions.delete(req.headers.authorization.slice('Bearer '.length));
        store.close();
      }
      return sendJson(res, 200, { ok: true });
    }

    if (isGet && pathname === '/api/events') {
      const datasetName = requireDataset(searchParams.get('dataset') || 'demo');
      return sendJson(res, 200, { events: store.events(datasetName) });
    }

    if (isGet && pathname === '/api/data') {
      const datasetName = requireDataset(searchParams.get('dataset') || 'demo');
      const eventId = id(searchParams.get('event') || 'first-event');
      const { revision } = store.event(datasetName, eventId);
      const tag = entityTag(`${datasetName}:${eventId}:${revision}`);
      return respondWithEtag(req, res, tag, () => store.state(datasetName, eventId));
    }

    if (
      isPost &&
      (Object.hasOwn(RECORD_WRITERS, pathname) || OTHER_POST_ROUTES.includes(pathname))
    ) {
      return handlePost(req, res, pathname, session);
    }

    return sendJson(res, 404, { error: 'Not found' });
  }

  const server = createServer(async (req, res) => {
    for (const [name, value] of Object.entries(SECURITY_HEADERS)) res.setHeader(name, value);
    try {
      await handleRequest(req, res);
    } catch (error) {
      if (!error.status) console.error(error);
      if (res.headersSent) {
        res.end();
        return;
      }
      sendJson(res, error.status || 500, {
        error: error.status ? error.message : 'Internal server error',
      });
    }
  });
  server.requestTimeout = REQUEST_TIMEOUT_MS;
  server.headersTimeout = HEADERS_TIMEOUT_MS;
  server.on('close', () => {
    clearInterval(pruneTimer);
    for (const session of demoSessions.values()) session.store.close();
    demoSessions.clear();
    operatorStore.close();
  });
  return { server, token };
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const publicDemo = process.env.CROWDX_PUBLIC_DEMO === '1';
  const allowedHosts = (process.env.CROWDX_ALLOWED_HOSTS || '')
    .split(',')
    .map((host) => host.trim())
    .filter(Boolean);
  if (process.env.RENDER_EXTERNAL_HOSTNAME) allowedHosts.push(process.env.RENDER_EXTERNAL_HOSTNAME);
  const { server, token } = createApp({
    dbPath: process.env.CROWDX_DB || undefined,
    token: process.env.CROWDX_TOKEN || undefined,
    publicDemo,
    allowedHosts,
  });
  const port = Number(process.env.PORT || 3000);
  if (publicDemo) {
    server.listen(port, '0.0.0.0', () => {
      console.log(`CrowdX public demo on port ${port}. Operator workspace is disabled.`);
    });
  } else {
    server.listen(port, '127.0.0.1', () => {
      console.log(
        `CrowdX: http://127.0.0.1:${port}\nOperator token: ${token}\nLocal only. Keep token private.`,
      );
    });
  }
}
