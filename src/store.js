import { mkdirSync } from 'node:fs';
import { dirname } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { InputError, business, journey, summarize } from './domain.js';

const DEFAULT = 'first-event';
const SCHEMA = `
  CREATE TABLE IF NOT EXISTS events (
    dataset TEXT NOT NULL, id TEXT NOT NULL, name TEXT NOT NULL, venue TEXT NOT NULL,
    start TEXT NOT NULL, end TEXT NOT NULL, status TEXT NOT NULL, revision INTEGER NOT NULL DEFAULT 0, meta_revision INTEGER NOT NULL DEFAULT 0,
    PRIMARY KEY(dataset,id)
  );
  CREATE TABLE IF NOT EXISTS event_records (
    dataset TEXT NOT NULL, event_id TEXT NOT NULL, kind TEXT NOT NULL, id TEXT NOT NULL,
    input TEXT NOT NULL, payload TEXT NOT NULL, created TEXT NOT NULL,
    PRIMARY KEY(dataset,event_id,kind,id),
    FOREIGN KEY(dataset,event_id) REFERENCES events(dataset,id)
  );
  CREATE TABLE IF NOT EXISTS cameras (
    dataset TEXT NOT NULL, event_id TEXT NOT NULL, id TEXT NOT NULL, status TEXT NOT NULL,
    updated TEXT NOT NULL, detail TEXT NOT NULL,
    PRIMARY KEY(dataset,event_id,id),
    FOREIGN KEY(dataset,event_id) REFERENCES events(dataset,id)
  );
  CREATE INDEX IF NOT EXISTS record_lookup ON event_records(dataset,event_id,kind);
`;
const DEMO_JOURNEYS = [
  [24, [{ mode: 'bts', km: 12, trips: 2 }]],
  [
    16,
    [
      { mode: 'mrt', km: 8, trips: 2 },
      { mode: 'walk', km: 0.5, trips: 2 },
    ],
  ],
  [18, [{ mode: 'bus', km: 6, trips: 2 }]],
  [12, [{ mode: 'car', km: 15, trips: 2, occupancy: 2 }]],
  [10, [{ mode: 'walk', km: 1, trips: 2 }]],
];

export function createStore(path) {
  if (path !== ':memory:') mkdirSync(dirname(path), { recursive: true });
  const db = new DatabaseSync(path);
  db.exec('PRAGMA journal_mode=WAL; PRAGMA busy_timeout=5000; PRAGMA foreign_keys=ON;');
  const version = db.prepare('PRAGMA user_version').get().user_version;
  if (version > 3) {
    db.close();
    throw Error('Database schema is newer than this application');
  }
  db.exec('BEGIN IMMEDIATE');
  try {
    db.exec(SCHEMA);
    if (
      !db
        .prepare('PRAGMA table_info(events)')
        .all()
        .some((c) => c.name === 'meta_revision')
    )
      db.exec('ALTER TABLE events ADD COLUMN meta_revision INTEGER NOT NULL DEFAULT 0');
    const old = db
      .prepare("SELECT name FROM sqlite_master WHERE type='table' AND name='records'")
      .get();
    if (version < 3 && old) {
      db.exec(`
        INSERT OR IGNORE INTO events(dataset,id,name,venue,start,end,status)
        SELECT DISTINCT dataset,'first-event','Imported event','','','','active' FROM records
        WHERE dataset IN ('demo','live');
        INSERT OR IGNORE INTO event_records(dataset,event_id,kind,id,input,payload,created)
        SELECT dataset,'first-event',kind,id,input,payload,created FROM records WHERE dataset IN ('demo','live');
      `);
    }
    db.exec('PRAGMA user_version=3; COMMIT');
  } catch (error) {
    db.exec('ROLLBACK');
    db.close();
    throw error;
  }
  const getEvent = db.prepare('SELECT * FROM events WHERE dataset=? AND id=?');
  const eventInsert = db.prepare(
    'INSERT INTO events(dataset,id,name,venue,start,end,status) VALUES(?,?,?,?,?,?,?)',
  );
  const bump = db.prepare('UPDATE events SET revision=revision+1 WHERE dataset=? AND id=?');
  const findRecord = db.prepare(
    'SELECT input,payload FROM event_records WHERE dataset=? AND event_id=? AND kind=? AND id=?',
  );
  const insert = db.prepare('INSERT INTO event_records VALUES (?,?,?,?,?,?,?)');
  const list = db.prepare(
    'SELECT kind,id,payload,created FROM event_records WHERE dataset=? AND event_id=? ORDER BY rowid',
  );
  const cameraList = db.prepare(
    'SELECT id,status,updated,detail FROM cameras WHERE dataset=? AND event_id=? ORDER BY id',
  );
  function event(ds, id = DEFAULT) {
    const e = getEvent.get(ds, id);
    if (!e) throw new InputError('Event not found', 404);
    return e;
  }
  function createEvent(ds, id, input) {
    const e = getEvent.get(ds, id);
    if (e) {
      const same = ['name', 'venue', 'start', 'end', 'status'].every((k) => e[k] === input[k]);
      if (!same) throw new InputError('Event ID already exists', 409);
      return { duplicate: true, data: e };
    }
    eventInsert.run(ds, id, input.name, input.venue, input.start, input.end, input.status);
    return { duplicate: false, data: event(ds, id) };
  }
  function updateEvent(ds, id, input, expected) {
    const e = event(ds, id);
    if (expected !== e.meta_revision) {
      if (['name', 'venue', 'start', 'end', 'status'].every((k) => e[k] === input[k])) return e;
      throw new InputError('Event changed. Refresh before editing.', 409);
    }
    db.prepare(
      'UPDATE events SET name=?,venue=?,start=?,end=?,status=?,revision=revision+1,meta_revision=meta_revision+1 WHERE dataset=? AND id=?',
    ).run(input.name, input.venue, input.start, input.end, input.status, ds, id);
    return event(ds, id);
  }
  function ensureDefault(ds) {
    if (!getEvent.get(ds, DEFAULT))
      createEvent(ds, DEFAULT, {
        name: ds === 'demo' ? 'Green Expo' : 'First event',
        venue: ds === 'demo' ? 'Sample venue · Bangkok' : '',
        start: '',
        end: '',
        status: ds === 'demo' ? 'active' : 'draft',
      });
  }
  function add(ds, kind, id, rawInput, payload, eventId = DEFAULT) {
    const e = event(ds, eventId),
      input = JSON.stringify(rawInput);
    const existing = findRecord.get(ds, eventId, kind, id);
    if (existing) {
      if (existing.input !== input)
        throw new InputError('ID already used with different data', 409);
      return { duplicate: true, data: JSON.parse(existing.payload) };
    }
    if (e.status === 'closed' && kind !== 'correction')
      throw new InputError('Event is closed. Reopen before recording.', 409);
    if (kind === 'correction') {
      const target = findRecord.get(ds, eventId, payload.kind, payload.targetId);
      if (!target) throw new InputError('Record not found', 404);
      const prior = rows(ds, eventId).filter((r) => r.kind === 'correction');
      if (prior.some((r) => r.targetId === payload.targetId && r.targetKind === payload.kind))
        throw new InputError('Record is already voided', 409);
      payload = { targetKind: payload.kind, targetId: payload.targetId, reason: payload.reason };
    }
    db.exec('BEGIN IMMEDIATE');
    try {
      insert.run(ds, eventId, kind, id, input, JSON.stringify(payload), new Date().toISOString());
      bump.run(ds, eventId);
      db.exec('COMMIT');
    } catch (err) {
      db.exec('ROLLBACK');
      throw err;
    }
    return { duplicate: false, data: payload };
  }
  function rows(ds, eventId = DEFAULT) {
    return list
      .all(ds, eventId)
      .map(({ kind, id, payload, created }) => ({ kind, id, created, ...JSON.parse(payload) }));
  }
  function state(ds, eventId = DEFAULT) {
    const e = event(ds, eventId),
      all = rows(ds, eventId);
    const corrections = all.filter((r) => r.kind === 'correction');
    const voided = new Set(corrections.map((r) => r.targetKind + ':' + r.targetId));
    const active = all.filter((r) => !voided.has(r.kind + ':' + r.id));
    const journeys = active.filter((r) => r.kind === 'journey');
    const batches = active.filter((r) => r.kind === 'count');
    const businessRecords = active.filter((r) => r.kind === 'business');
    const summary = summarize(
      journeys,
      batches.filter((r) => ['manual', 'vision'].includes(r.source)),
      businessRecords.at(-1) ?? null,
    );
    summary.cameraFlow = {
      entries: batches.filter((r) => r.source === 'entry').reduce((a, r) => a + r.count, 0),
      exits: batches.filter((r) => r.source === 'exit').reduce((a, r) => a + r.count, 0),
    };
    const cameras = cameraList.all(ds, eventId);
    return {
      dataset: ds,
      event: e,
      journeys,
      batches,
      businessRecords,
      corrections,
      records: all.map((r) => ({ ...r, voided: voided.has(r.kind + ':' + r.id) })),
      cameras,
      summary,
    };
  }
  function heartbeat(ds, eventId, cameraId, status, detail) {
    event(ds, eventId);
    const updated = new Date().toISOString();
    db.prepare(
      'INSERT INTO cameras VALUES(?,?,?,?,?,?) ON CONFLICT(dataset,event_id,id) DO UPDATE SET status=excluded.status,updated=excluded.updated,detail=excluded.detail',
    ).run(ds, eventId, cameraId, status, updated, detail);
    bump.run(ds, eventId);
    return { id: cameraId, status, updated, detail };
  }
  function events(ds) {
    return db.prepare('SELECT * FROM events WHERE dataset=? ORDER BY rowid').all(ds);
  }
  function seed() {
    const exists = getEvent.get('demo', DEFAULT);
    ensureDefault('demo');
    ensureDefault('live');
    if (exists) return;
    DEMO_JOURNEYS.forEach(([people, legs], i) => {
      const input = { people, legs };
      add('demo', 'journey', 'sample-' + (i + 1), input, journey(input));
    });
    for (const [source, count] of [
      ['manual', 100],
      ['vision', 96],
    ]) {
      const b = { source, count };
      add('demo', 'count', 'sample-' + source, b, b);
    }
    for (const [source, count] of [
      ['entry', 320],
      ['exit', 110],
    ]) {
      const sample = { source, count, cameraId: 'sample-camera' };
      add('demo', 'count', 'sample-' + source, sample, sample);
    }
    const b = { revenue: 24000, cost: 16000, visitors: 100, surveyComparable: true };
    add('demo', 'business', 'sample-business', b, business(b));
    createEvent('demo', 'community-market', {
      name: 'Community Market',
      venue: 'Sample venue · Bangkok',
      start: '',
      end: '',
      status: 'draft',
    });
  }
  return {
    add,
    rows,
    state,
    seed,
    ensureDefault,
    event,
    events,
    createEvent,
    updateEvent,
    heartbeat,
    close: () => db.close(),
  };
}
