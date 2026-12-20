# Local data

CrowdX keeps operator data in a local SQLite file. Nothing is sent to an outside service.

| Mode              | Where the data lives                                          | How long it lasts                                                       |
| ----------------- | ------------------------------------------------------------- | ----------------------------------------------------------------------- |
| Explore demo      | In-memory SQLite, one private store per browser session       | Deleted after 45 minutes without API requests, or when the server stops |
| Connect workspace | `data/crowdx.sqlite`, created on first start (git ignores it) | Kept until you delete it                                                |

A fresh start creates the database, a made-up _Operator Demo_ dataset and an empty _Live_ dataset. To use a different file:

```bash
CROWDX_DB="/absolute/path/to/crowdx.sqlite" npm start
```

## Backups

Stop the server and any vision worker first. Then copy the whole `data/` folder, including the `-wal` and `-shm` files. Do not copy the file while something is writing to it. The `.backup` command in the `sqlite3` shell works too.

Never commit `data/`, `*.sqlite*`, `.crowdx-outbox/`, videos or model weights. `.gitignore` excludes them and `npm run preflight` checks for them.

## Schema

The schema version lives in SQLite's `user_version`, currently 3. When a database from an older version is opened, it is migrated inside one transaction. The old `records` rows are copied into `event_records` under an event called _Imported_, and the old table stays as it was.

A production setup would also need tested backup and restore steps, a rollback plan and an agreed retention policy.
