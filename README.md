# C5 — Multi-layer caching and cache stampede, measured

CSC13114 · 23KTPM1 seminar · topic C5.
The study itself is in [REPORT.md](REPORT.md). This file gets you from a fresh clone to the numbers.

**Question.** When a hot key expires under steady load across 4 server instances, how many
database queries reach the database with and without an in-process cache layer (L1), with and
without request coalescing (single-flight or a Redis lock), and how much latency (ms) does each add?

## What you need

| Tool | Version we used | Notes |
|---|---|---|
| Docker Desktop (or Docker Engine + Compose v2) | Docker 29.8.0, Compose v5.5.1 | runs Redis and PostgreSQL |
| Node.js | 24.21.0 (anything ≥ 22 should work) | runs the app instances and the load generator |
| git | any | |

Ports used on `127.0.0.1`: **56379** (Redis), **55432** (PostgreSQL), **3101–3104** (app instances).
They were picked so they do not collide with a Redis or Postgres you may already run.

## From a fresh clone to the numbers

```bash
git clone <this repository>
cd c5-cache-stampede
docker compose up -d --wait      # Redis 8.10.3 + PostgreSQL 18.7, pinned by digest
npm ci                           # exact versions from package-lock.json
npm run measure                  # 5 runs x 6 configurations, about 12 minutes
```

`npm run measure` prints one line per run and then the summary table (median [min–max] per
configuration). Everything it measured is written to `results/<session>/`.

- Quicker check (1 run per configuration, about 2.5 minutes): `npm run measure:quick`
- Only some configurations: `npm run measure -- --runs 5 --configs L2-none,L2-lock`
- Recompute the table from the raw files of the session named in `results/LATEST` (the one REPORT.md
  quotes), without re-running: `npm run summarize`. Any other session: `npm run summarize -- <session>`
  (or `npm run summarize -- <session folder name>`)

When you are done: `docker compose down`.

## What one run does

1. Removes this study's own keys from Redis and resets the product row to version 1.
2. Starts 4 app instances (`src/server.js`) in one of the six configurations below.
3. Puts the product in Redis with a TTL that ends exactly **12 s** after the load starts.
4. Schedules **1000 requests/s** for **20 s**, open loop, round-robin over the instances (`src/load.js`).
   The HTTP client reuses up to 128 sockets per instance. When all are busy, request latency includes the wait for a socket.
5. At **4 s** updates the product in PostgreSQL and in Redis (keeping its TTL), to measure staleness.
6. Collects every request (latency, which layer answered, which version) and every DB query
   (when it asked for a connection, got one, finished).

| Configuration | L1 (in-process, TTL 5 s) | On a Redis miss |
|---|---|---|
| `L2-none` | off | every request queries the DB |
| `L2-singleflight` | off | one DB query per instance, others in that instance wait for it |
| `L2-lock` | off | Redis lock (`SET NX PX`): one DB query across all instances, others poll Redis |
| `L1L2-none` | on | every request queries the DB |
| `L1L2-singleflight` | on | as above |
| `L1L2-lock` | on | as above |

All fixed parameters are in [`src/config.js`](src/config.js).

## Output

```
results/
  LATEST                          session REPORT.md quotes (measure sets it to the newest one)
  measure-console.log             console output of the reported session
  <session>/
    meta.json                     machine, versions, every parameter
    summary.md / summary.json     the table in REPORT.md
    <configuration>/run<k>/
      requests.ndjson.gz          one line per request: t (ms since start), lat (ms), i (instance),
                                  src (l1 | l2 | db | sf | lockwait), v (version), err
      server-stats.json           per instance: counters and every DB query's timestamps
      run.json                    this run's computed numbers
  dev/                            trial sessions from building the harness (not reported; see AI-LOG.md)
```

## If something goes wrong

- **`port is already allocated`** on `docker compose up`: something else uses 56379 or 55432.
  Change the left-hand port in `docker-compose.yml` and set `REDIS_URL` / `PG_URL`
  (for example `REDIS_URL=redis://127.0.0.1:56380`).
- **`listen EADDRINUSE` on 3101–3104**: check which process owns the listening port before starting another benchmark.
- **`connect EADDRINUSE` on Windows**: the client failed to allocate a local socket. Check the raw request logs for errors and allow closed connections to leave `TIME_WAIT` before repeating the run.
- **`max send lag ms` is large (> 20)** in the table: the load generator could not keep its
  schedule; close other heavy programs and re-run. Latency numbers from such a run are not comparable.
- On Windows PowerShell, do not pipe `npm run measure` into `Select-Object -First N`: it stops
  the pipeline and kills the run.
