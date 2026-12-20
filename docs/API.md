# CrowdX API contract

The local base URL is http://127.0.0.1:3000. JSON POST requests must use the content type application/json. Protected routes need an `Authorization: Bearer <token>` header. The server prints the operator token when it starts. A demo session gets its own temporary bearer token and a separate in-memory SQLite store. A demo token cannot read Live data or write worker batches and heartbeats. Never log tokens.

| Method | Path                                     | Purpose                                                      |
| ------ | ---------------------------------------- | ------------------------------------------------------------ |
| GET    | /api/health                              | Public check that the server is up                           |
| GET    | /api/factors                             | Public list of emission factors and their sources            |
| POST   | /api/demo                                | Body {}. Creates a private workspace with made-up data       |
| GET    | /api/session                             | The caller's role                                            |
| POST   | /api/logout                              | Body {}. Closes a demo. The operator UI clears its own token |
| GET    | /api/events?dataset=live                 | List of events                                               |
| POST   | /api/events                              | Create an event with a client-chosen ID                      |
| POST   | /api/event-settings                      | Rename, or change schedule and status, using meta_revision   |
| GET    | /api/data?dataset=live&event=first-event | Snapshot of one event, with an ETag                          |
| POST   | /api/update                              | Manual, legacy vision, entry and exit counts                 |
| POST   | /api/journeys                            | A surveyed group's journey                                   |
| POST   | /api/business                            | Financial snapshot                                           |
| POST   | /api/corrections                         | Void a record with a reason and keep the original            |
| POST   | /api/cameras                             | Operator heartbeat for one camera and event                  |

Event fields:

- `dataset`: `demo` or `live`
- `id`: the event ID
- `name`: 1 to 100 characters
- `venue`: optional, up to 120 characters
- `start` and `end`: ISO dates as YYYY-MM-DD, or empty
- `status`: `draft`, `active` or `closed`

An update sends `eventId`, `revision` (the event's `meta_revision`) and the complete metadata. Metadata and camera data have separate revisions, so incoming camera data does not invalidate an event edit. An edit based on an old revision is rejected. Sending the same metadata again returns the existing data.

Records carry `eventId`, `dataset` and `id`. If a caller leaves out `eventId`, it defaults to `first-event`. IDs use letters, digits, hyphens and underscores, 1 to 100 characters. The same dataset, event, kind and ID with an identical payload returns 200. The same ID with a different payload returns 409. A new record returns 201. A closed event rejects new records until it is reopened. Retries of existing records and corrections still work.

```json
{
  "dataset": "live",
  "id": "market-01",
  "name": "Community market",
  "venue": "Sample hall",
  "start": "2027-05-24",
  "end": "2027-05-25",
  "status": "active"
}
```

Journey example:

```json
{
  "dataset": "live",
  "eventId": "first-event",
  "id": "journey-001",
  "people": 10,
  "legs": [
    { "mode": "bts", "km": 5, "trips": 2 },
    { "mode": "bus_diesel", "km": 3, "trips": 1, "occupancy": 20 }
  ]
}
```

Limits for a journey: 1 to 12 legs, a group of 1 to 100000 people, 0.01 to 10000 km per leg, 1 or 2 trips, and occupancy of 1 to 8 for a car or 1 to 150 for a diesel bus. The allowed modes come from /api/factors. A leg may also carry `customFactor` (0 to 100) with a `customSource` of up to 300 characters. The factor's value, unit, source, year, URL and note are stored with the record, so changing the defaults later does not change old records.

Manual entry:

```json
{ "dataset": "live", "eventId": "first-event", "id": "count-001", "source": "manual", "count": 5 }
```

`count` is a positive integer up to 100000. The source `vision` holds historical track IDs. The sources `entry` and `exit` are directional crossings and need a `cameraId`. They stay separate from manual entries and verified attendance.

Financial snapshot:

```json
{
  "dataset": "live",
  "eventId": "first-event",
  "id": "fin-001",
  "revenue": 24000,
  "cost": 16000,
  "visitors": 100,
  "surveyComparable": true
}
```

`revenue` and `cost` run from 0 to 1e9 THB and are rounded to the satang. `visitors` is an integer from 0 to 1e7, where 0 means unknown. `surveyComparable` confirms that the survey and the visitor count cover the same people. If it is missing or makes no sense, survey coverage is left out. The latest financial snapshot that has not been voided drives the summary.

Correction:

```json
{
  "dataset": "live",
  "eventId": "first-event",
  "id": "void-001",
  "kind": "count",
  "targetId": "count-001",
  "reason": "Mistaken input"
}
```

`kind` is `count`, `journey` or `business`. The original record stays but is left out of the totals. Add a new record if you need to replace it. A correction cannot be voided in this version.

Heartbeat:

```json
{
  "dataset": "live",
  "eventId": "first-event",
  "cameraId": "camera-1",
  "status": "online",
  "detail": "Crossing counter active"
}
```

`status` is `online`, `reconnecting`, `stopped` or `error`. The UI treats an `online` heartbeat older than 20 seconds as stale. A heartbeat never carries frames or credentials. The server sets the timestamp.

## Responses and boundaries

- Status codes: 200 for a read, an update or a replay; 201 for a new record; 304 for an unchanged snapshot.
- Errors: 400 bad input, 401 not signed in, 403 wrong role, origin or host, 404 unknown event or route, 409 conflict, 413 body too large, 415 wrong media type, 429 demo capacity reached.
- A state request returns `event`, `journeys`, `batches`, `businessRecords`, `corrections`, `records`, `cameras` and `summary`. The ETag is computed from the event revision before the ledger is loaded. The query is limited to one dataset and event. When the revision changes, the server sends the whole event ledger, and the browser shows 25 records per history page. For large data you would add server-side pagination and stored aggregates.
- Limits: 24 private demos at once, 12 events per demo, and 2000 records per demo event. A demo is deleted after 45 minutes without requests. This is a local tool with no distributed auth and no scaling guarantee.
