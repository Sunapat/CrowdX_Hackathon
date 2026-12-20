# CrowdX

CrowdX shows mall event organizers three numbers in one place: how many people came, whether the event paid for itself, and how much carbon their trips produced.

![CrowdX overview dashboard](docs/screenshots/overview.png)

A camera worker counts people crossing a line in each direction. Staff enter verified attendance and the event's revenue and cost. A short survey of visitors' trips gives an estimate of travel CO₂e. Each number keeps its source, so a camera count is never shown as verified attendance.

This started as a team entry, _AI Smart Event & Carbon Tracker_, at the MUICT × The Mall Hackathon 2026, where the team won the Team Synergy Award. This repository is my rebuild of the idea after the hackathon. It is a portfolio project. The Mall and the organizers did not endorse it, and it contains no organizer logos, footage or real event data.

## The problem

Malls run events all year, but attendance is usually guessed by eye or counted by hand. Organizers cannot show sponsors what an event was worth, and carbon reports get written after the event from memory. CrowdX is for organizers and mall operations staff who need numbers they can defend, with a history of every change.

## What works today

| Feature                                                                 | State                                      |
| ----------------------------------------------------------------------- | ------------------------------------------ |
| Line-crossing counter (YOLOv8 + ByteTrack), horizontal or diagonal      | Works. Accuracy has not been measured yet. |
| Events: create, edit, close, manual attendance, camera status           | Works                                      |
| Finances: revenue, cost, verified attendance, cost-recovery ratio       | Works. The ratio is plain revenue ÷ cost.  |
| Travel emissions: multi-leg trips, documented factors                   | Works. Travel only.                        |
| Audit history: void a record with a reason, then replace it             | Works                                      |
| Event report, trip CSV, full audit CSV, print and PDF layout            | Works                                      |
| Private demo without a token, light and dark theme, Thai and English UI | Works                                      |

The hackathon version had more than this, and I have not rebuilt it: break-even progress charts and a pacing forecast, spillover between mall zones, carbon benchmarks against similar events, electricity inputs, and the Green Event certification workflow.

## Run it

You need Node.js 22.13 or newer. The app has no npm runtime dependencies.

```bash
git clone <this-repository>
cd crowdx
npm ci
npm start
```

Open <http://127.0.0.1:3000>.

- **Explore demo** opens a private workspace with made-up data. It needs no token, lives in memory, and is deleted after 45 minutes without requests.
- **Connect workspace** asks for the operator token that the server prints in the terminal. Its data goes into a local SQLite file under `data/`, which git ignores.

Node 22 prints an `ExperimentalWarning` for the built-in `node:sqlite` module. That is expected.

## How it fits together

```mermaid
flowchart TD
    U[Browser UI] -->|JSON + bearer token| A[Node HTTP API]
    V[Python vision worker] -->|crossing batches + heartbeat| A
    A --> S[Validation + event store]
    S --> C[Shared calculation domain]
    S --> D[(SQLite, WAL)]
    A -->|versioned snapshot, ETag| U
```

| Part                         | Files                                                    |
| ---------------------------- | -------------------------------------------------------- |
| UI shell, views, styling     | `public/ui.js`, `public/styles.css`, `public/index.html` |
| Session, navigation, drafts  | `public/app.js`, `public/i18n.js`                        |
| HTTP API (plain `node:http`) | `server.js`                                              |
| Calculation and validation   | `src/domain.js`, `src/factors.js`                        |
| SQLite storage and migration | `src/store.js`                                           |
| Optional vision worker       | `vision/ai_node.py`                                      |

A few design choices:

- **One calculation, used twice.** The browser preview imports the same `journey()` function the server uses to save, so a preview can never differ from what gets stored.
- **Safe retries.** Every record carries an ID from the client. Sending the same ID and payload again returns the existing record (200). Sending the same ID with a different payload is rejected (409). The worker keeps its counts in a file on disk and relies on this, so a network timeout cannot count anyone twice.
- **Corrections never delete.** A wrong record is voided with a reason and replaced. The original stays in the history.
- **Separate counts.** Camera crossings, manual entries and verified attendance are different fields. Missing data shows as a dash, not as zero.
- **The server checks everything.** It validates types, ranges and units, because a client can always be bypassed. For example, `["bts"]` is rejected where `"bts"` is expected.
- **Demos are isolated.** Each demo session gets its own in-memory database with no path to the operator's file.
- **Local by default.** The server binds to loopback, checks host and origin, limits JSON bodies to 32 KiB, uses prepared statements, escapes HTML under a strict CSP, and protects CSV exports from formula injection. This is a single-operator prototype, not a multi-user service.

## Tests and code style

```bash
npm run check          # syntax check
npm test               # 50 Node tests: domain, API, storage, views
python3 -m unittest discover -s vision -p 'test_*.py'   # 16 worker tests
python3 tests/worker_integration.py                     # Python → Node → SQLite
npm run preflight      # looks for private paths and secrets before a commit
```

CI checks formatting with Prettier (JavaScript, CSS, HTML, Markdown; `npm run format:check`, or `npm run format` to fix) and with Black and Ruff for Python (`pip install black ruff`, then `black vision tests` and `ruff check vision tests`).

GitHub Actions runs all of this on every push. The Playwright browser test in `tests/browser_smoke.py` runs as a separate job that does not block a merge.

## Put the demo online

The server has a demo-only mode for public hosting. It turns off the operator token, rejects camera writes, keeps everything in memory, and accepts only the host names you list.

```bash
docker build -t crowdx-demo .
docker run --rm -p 3000:3000 -e CROWDX_ALLOWED_HOSTS=localhost crowdx-demo
```

On [Render](https://render.com), create a Blueprint from this repository. It reads `render.yaml`, and Render's own host name is accepted automatically. On any other host, set `CROWDX_PUBLIC_DEMO=1` and `CROWDX_ALLOWED_HOSTS=your.domain.example`. A visitor's demo is deleted after 45 minutes without requests. A free-tier instance may sleep and take a moment to wake up.

## The vision worker

The worker is optional. It needs macOS or Linux, Python 3.11 or 3.12, and a video you are allowed to use.

```bash
python3 -m venv .venv
source .venv/bin/activate
python -m pip install -r vision/requirements.txt
export CROWDX_TOKEN="<operator token from the server terminal>"
python vision/ai_node.py --video "/path/to/video.mp4" --dataset live --event first-event --camera camera-1 --line 0.5 --direction down --preview
```

For a diagonal line, use `--line-points X1,Y1,X2,Y2` with each value as a fraction of the frame. To count a clip without the server, add `--offline`. It prints the totals and needs no token. A public sample clip, its credit and the steps for measuring accuracy are in [samples/README.md](samples/README.md) and [docs/BENCHMARK.md](docs/BENCHMARK.md).

The worker follows each person's feet across the line. It uses a small dead zone around the line and waits for two stable frames before it counts a crossing. It sends only counts and a heartbeat. No frames or identities leave the process. People hiding behind each other and track ID switches can still throw the counts off, so the dashboard calls them crossings and not unique visitors.

Model weights and videos are not in this repository. Check the licenses of Ultralytics, of any weights you download, and of any clip you use. More detail is in [docs/AI.md](docs/AI.md).

## My part

In the hackathon team I worked on:

- **Backend.** The API that collects live counts from the AI worker, and the calculation logic for break-even and for carbon.
- **Frontend and UX.** The web dashboard, the break-even progress charts, status indicators and live monitoring views, designed so mall staff without a technical background could read them and act.
- **ESG research.** I read the TGO carbon-reduction activity standards and greenhouse gas emission factors to design the Green Event certification workflow.
- **Presentation.** The slides, and the live demo on stage with a teammate.

The YOLOv8 + ByteTrack counting was a team effort.

I built this repository, versions 3 and 4, after the hackathon with AI coding assistants. They helped with design, code and tests. I read the result, ran it and changed it. I treat the hackathon work and this rebuild as two separate things.

## What I learned

- A camera crossing is not an attendance figure. Keeping camera, manual and verified counts apart changed the UI, the API and the wording I use.
- Carbon results depend on the activity data, the unit of the factor and how full the vehicle is. Mixing passenger-km and vehicle-km factors gives wrong answers without any error.
- With idempotent writes and an on-disk outbox, "the network failed after the server saved" is a case the system handles, not a bug.

## What I would do next

- Count people by hand in a few clips, compare with the worker, and publish the numbers (method in [docs/BENCHMARK.md](docs/BENCHMARK.md), helper in `vision/evaluate_counts.py`).
- Replace the simple cost-recovery ratio with the event-type break-even model the team designed.
- Add back the pacing forecast, the progress charts, the carbon benchmarks and the electricity inputs.
- Paginate the event history and store aggregates. Add per-user login and roles before anyone runs this with more than one user.
- Run real usability sessions. None have happened yet.
- Try TypeScript for the shared domain module.

## Limits

- The demo data is made up. The emission factors come from different sources, years and boundaries (see [docs/CARBON.md](docs/CARBON.md)). The app does not claim an audited footprint or a certification.
- The public demo is a throwaway site with synthetic data. The full operator workspace, with SQLite and the camera worker, only runs locally. I have not done a load test or a security audit. A real deployment would need permission from the organization, a privacy impact assessment, signage, TLS, access control and monitoring.
- I checked the browser UI by hand on macOS. The automated browser test is not a required check yet.

## More documentation

- [Architecture and code walkthrough](docs/ARCHITECTURE.md)
- [API contract](docs/API.md)
- [Travel emissions: method and sources](docs/CARBON.md)
- [Vision worker: running it and its limits](docs/AI.md)
- [How to measure counting accuracy](docs/BENCHMARK.md)
- [Sample clip and credit](samples/README.md)
- [Local data and backups](docs/LOCAL_DATA.md)
- [Interface and workflow rules](docs/DESIGN.md)
- [Case study](docs/CASE_STUDY.md)

## Rights

This is a team-originated project shown as a portfolio piece. No license for reuse is granted, and all rights are reserved. No real database, credentials, footage, model weights or organizer branding is included.
