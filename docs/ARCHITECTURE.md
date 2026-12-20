# CrowdX architecture and design

This document explains the code structure, data flow, calculations, validation and limits of the system, for readers who want to read or extend it. See the README for how to run it.

## 1. File map

| File                        | What to look at                                                           |
| --------------------------- | ------------------------------------------------------------------------- |
| package.json                | scripts, node version, dependencies                                       |
| server.js                   | createApp, auth, readJSON, WRITES, GET/POST routes                        |
| src/domain.js               | number/text/id, journey, business, summarize, eventInput                  |
| src/factors.js              | FACTORS, unit, years, source and note                                     |
| src/store.js                | SCHEMA, createStore, migration, add, state, corrections, heartbeat        |
| public/index.html           | app shell mount, scripts, print area                                      |
| public/styles.css           | CSS tokens, cards, floating navigation/mobile nav, themes, print          |
| public/ui.js                | esc, markup helpers, shell, welcome, overview, each page's view           |
| public/app.js               | controller: connect, changeContext, save, refresh, lock, event delegation |
| public/i18n.js              | t() and the language mappings                                             |
| vision/ai_node.py           | CrossingCounter, Outbox, process_video, main                              |
| vision/evaluate_counts.py   | metrics: compare AI counts with a manual reference                        |
| tests/\*.test.js            | unit/API/persistence/view regressions                                     |
| tests/browser_smoke.py      | browser workflows, responsive checks, screenshot capture                  |
| tests/worker_integration.py | Python → Node → SQLite with synthetic tracks                              |
| scripts/preflight.mjs       | keeps runtime/private files out of commits                                |

## 2. How the frontend, backend and database connect

```mermaid
sequenceDiagram
  participant U as User
  participant F as Frontend
  participant A as API
  participant D as SQLite
  U->>F: Fill in journey
  F->>F: journey() preview
  U->>F: Save
  F->>A: POST journey + token + id
  A->>A: Validate + calculate
  A->>D: Insert record/factor snapshot
  D-->>A: Stored
  A-->>F: 201 / replay 200
  F->>A: GET event state
  A-->>F: Summary + ETag
  F-->>U: Updated UI
```

The HTML loads app.js as an ES module. app.js holds the UI state: token, role, dataset, eventId, page, data and dirty. ui.js returns HTML strings built from that state, escaping dynamic data. app.js uses event delegation for clicks and submits, so a new page can be rendered without attaching listeners to every button again.

When the user clicks Explore demo, POST /api/demo creates an in-memory SQLite database that belongs only to that session, returns a temporary bearer token, and then the app loads the event list and state. The operator token uses the SQLite file on disk. GET /api/data with an ETag runs every 3 seconds while the tab is visible; if the revision has not changed, the server answers 304 and does not build the full summary. When the data changes, the summary is calculated from the active records and the screen is updated without overwriting a draft.

### Why SQLite?

It is easy to run locally, needs no extra database service, and offers transactions and parameterized SQL. WAL helps reads and writes in this local architecture. The limit is that it is not suited to distributed or multi-tenant production. With several processes, heavy traffic or many cameras, the database and telemetry storage should be redesigned and load tested.

### Why the native Node HTTP server?

The project has few routes and focuses on domain fundamentals. A framework is not needed just to show a longer technology list. If the project grew, the framework, RBAC, REST schema and deployment could be chosen to fit the team's needs.

## 3. Domain calculations

Open src/domain.js. The number() function accepts a finite number within a range and checks for an integer when required. journey() validates the group, the number of legs, the mode string, distance, trip multiplier and occupancy. The preview imports /domain.js from the server, which is the same file the backend imports in Node, so there is only one set of formulas.

Example: BTS, 10 people, 5 km each way round trip, EF .03421 kg CO₂e/pkm. Result: 10 × 5 × 2 × .03421 = 3.421 kg.
If the same group also travels on a diesel bus for 3 km one way, occupancy 20, vehicle EF = 2.7406 / 2.85 ≈ 0.9616 kg CO₂e/vehicle-km (3 km × 0.9616 ÷ 20 per person). Result: about 1.4424 kg. Total: about 4.8634 kg. The number of respondents stays 10, because one journey can have several legs.

Denominators:

- Manual entries: the number of recorded entries
- Track IDs: the number of distinct IDs, not unique visitors
- AI entries/exits: the number of line crossings
- Verified attendance: the number confirmed by the operator; used for net and cost per attendee
- Surveyed people: the number of respondent groups; never assume they are everyone
- No survey = null (unknown); walk-only = 0 emissions as an operational convention
- Break-even = revenue ÷ cost × 100; with cost 0 there is no ratio
- Revenue and cost are stored as integer satang to avoid drift in money calculations

## 4. Validation and idempotency

v2 accepted the mode ["bts"] because JavaScript coerces property lookups. v3 checks typeof mode === "string" before checking FACTORS. The API answers 400 and no bad data enters the database. Frontend validation helps the user experience, but the server must always validate because a client can send requests on its own.

When the user clicks Save, the app creates a UUID and keeps a signature of the request. If the server received the data but the response was lost, the client resends it with the same ID. store.add looks at the scope dataset + event + kind + id, and the input. If it is the same, it answers duplicate (200) and does not add the count again; if the payload changed, it answers 409. A correction is a new record with a reason and a target ID; the summary removes the target from the active records, but the history stays. To correct by recording new data, use a new ID.

## 5. AI pipeline

```mermaid
flowchart TD
 A[Authorized file or RTSP] --> B[OpenCV]
 B --> C[YOLO person class]
 C --> D[ByteTrack ID]
 D --> E[Normalized bottom-center]
 E --> F[CrossingCounter]
 F --> G[Persist outbox]
 G --> H[HTTP API]
 H --> I[Event records]
 I --> J[Dashboard]
```

YOLO finds people in each frame; ByteTrack links the detections into IDs. CrossingCounter compares the bottom-center point with a line in normalized 0..1 coordinates: a horizontal line by default, or any straight line given with --line-points (the line is treated as infinite and the side is the sign of the cross product). A person must be seen stable on the opposite side for two frames before an entry or exit is counted. The deadband reduces jitter counts near the line. An ID that disappears for longer than max_gap resets its baseline. After a reconnect, the tracker baseline starts fresh. The system can still miscount because of occlusion, ID switches and the camera angle. Never claim that it always detects unique people.

The outbox stores the aggregate crossing events in a local file before sending. A retry uses the same ID. The heartbeat sends the status and the camera/event IDs separately from the people counts. No pictures or identities are sent. It runs on macOS/Linux because it uses an fcntl lock for the queue. With --offline the worker counts a local video and only prints the totals. Read docs/AI.md to run it and to measure accuracy once you have footage, and docs/BENCHMARK.md for the measurement steps.

## 6. Security

The token is not kept in browser storage; only the theme and language preferences are. An anonymous demo cannot reach the operator's Live data. By default the server binds to loopback and checks the host and origin. JSON is limited to 32 KiB. SQLite uses prepared statements. HTML escaping and the CSP reduce XSS; CSV export protects against formula injection. The optional public demo mode (CROWDX_PUBLIC_DEMO=1) serves only disposable in-memory demos, disables the operator token and accepts only the host names in CROWDX_ALLOWED_HOSTS. Do not expose the full operator server to the internet without auth, TLS, RBAC and a suitable security assessment.

## 7. Screen structure (v4)

- `primaryPage()` in ui.js maps sub-routes to the main menu; `sectionNav()` builds the tabs; app.js keeps the draft and the event context.
- `visitorFlow()` reads summary.cameraFlow.entries/exits without adding manual counts; `flowHistory()` groups the recorded times into hourly buckets; it does not use the time in the video.
- `reportDocument()` is the same HTML report used for Preview and Print; `reportBody()` builds the tables from the existing snapshot. The CSV still comes from the controller.
- The event switcher uses details/summary and switches events through changeContext(); the dataset appears only in the operator's Settings.
- The API, schema and vision worker are unchanged. The new demo set contains only sample directional counts; it does not overwrite existing data.
