# CrowdX case study

## Problem

Mall event organizers have to show sponsors and tenants whether an event was worth it. Attendance is guessed or counted by hand, the finances get reviewed after the event, and the carbon report is put together afterwards. The hackathon brief was _Smart Retail Solutions for a Sustainable Future_. CrowdX covers one part of it: attendance evidence, cost recovery and a travel emission estimate in one place.

## Users

- **Event organizers and mall operations staff** record and verify attendance, enter revenue and cost, run a travel survey and export a report.
- **Reviewers** read the history to see what was recorded, what was corrected and why.

## Decisions

| Decision                                                            | Why                                                                              |
| ------------------------------------------------------------------- | -------------------------------------------------------------------------------- |
| A demo that needs no token and is deleted after use                 | Anyone can try the product without credentials or real data                      |
| Data grouped by event                                               | Several events can run without mixing records                                    |
| Camera crossings, manual entries and verified attendance kept apart | A camera track is not a unique visitor, and mixing them would misstate results   |
| One calculation module for the preview and the server               | The preview cannot disagree with what gets stored                                |
| Idempotent writes and an outbox in the worker                       | A retry after a timeout never counts twice                                       |
| Corrections that add a record with a reason                         | Mistakes get fixed and the history stays complete                                |
| `null` shown as "no data", not as zero                              | Unknown and zero mean different things                                           |
| Plain Node HTTP and SQLite, no framework                            | Less to learn and maintain, so the effort goes into domain logic and data safety |

## Evidence

The repository has 50 Node tests (domain, API, storage, views), 16 worker tests, an integration test from Python through Node into SQLite, and CI on every push. I ran the vision worker end to end on a local clip. I have not measured counting accuracy or run a usability study.

## Compared with the hackathon work

Built here: directional counting, event workspace, finances with a cost-recovery ratio, travel emissions, audit history and reports.

Not rebuilt: break-even progress charts and pacing forecast, spillover between zones, carbon benchmarks, electricity inputs, event-type break-even models and the Green Event certification workflow. Waste was already cut from the final competition build.

## Next steps

Measure counting accuracy on clips counted by hand, build the event-type break-even model, add pagination and per-user login, and run usability sessions.
