Repository: https://github.com/HaoKiet10/c5-cache-stampede · Team: 23127078, 23127116 · CSC13114 23KTPM1 · topic C5

# Two cache layers and a lock: what reaches the database when a hot key expires?

## 1. Question

> When a hot key expires under steady load across 4 server instances, how many database queries
> reach the database **with and without an in-process cache layer (L1)**, **with and without request
> coalescing** (in-process single-flight, or a Redis lock), and how much latency (ms) does each add?

Primary metric: **DB queries fired by one key expiry** (count). Costs: **latency** (ms: p99, max, and
requests slower than 100 ms), **Redis commands**, and **stale responses** after an update.

## 2. Setup

| | |
|---|---|
| Machine | AMD Ryzen 7 260, 16 logical CPUs, 23 GB RAM, Windows 11 (10.0.26200), Docker Desktop 29.8.0 (WSL 2) |
| Software | Node.js v24.21.0 · Redis 8.10.3 · PostgreSQL 18.7 (images pinned by digest) · npm `redis` 6.4.0 · npm `pg` 8.23.1 |
| App | 4 Node processes (`src/server.js`), one shared Redis (L2), one shared PostgreSQL |
| Data | one product row; the hot key `product:1` |
| Load | open loop, **1000 req/s** for **20 s**, round-robin over the 4 instances = 20,000 requests per run |
| Events | **t = 4 s** product updated (DB, then Redis with `KEEPTTL`) · **t = 12 s** the Redis key's TTL ends |
| Runs | **5 per configuration**, 30 in total, configuration order rotated between repetitions; median [min–max] reported |

**Held fixed in every configuration** (`src/config.js`): machine, versions, data, load schedule,
event times, DB query cost (**200 ms**, `pg_sleep`), DB pool (**10 connections per instance**, opened
before the run), L2 TTL after a reload (30 s), L1 TTL (5 s), lock TTL (3 s), lock poll interval
(25 ms), and L1 phase: instance *i*'s first L1 entry lives 1.25·(*i*+1) s, so the four L1 caches are out
of phase like servers started at different times.

## 3. Baseline and changes

A 2 × 3 grid. Every comparison below changes **one** switch and keeps the other.

| | on a Redis miss: **none** (baseline) | **single-flight** (one DB load per process) | **Redis lock** (`SET NX PX`, one load across all) |
|---|---|---|---|
| **L1 off** (Redis only) — baseline | `L2-none` | `L2-singleflight` | `L2-lock` |
| **L1 on** (memory, then Redis) | `L1L2-none` | `L1L2-singleflight` | `L1L2-lock` |

## 4. Results

Source: `results/2026-12-03T15-45-49-808Z/summary.md` (recomputed from the raw files by
`npm run summarize`). Median [min–max] over 5 runs; "after expiry" = requests sent from 12 s on.

| metric | L2-none | L2-singleflight | L2-lock | L1L2-none | L1L2-singleflight | L1L2-lock |
|---|---:|---:|---:|---:|---:|---:|
| **DB queries** | **212** [207–219] | **4** | **1** | **55** [54–58] | **1** | **1** |
| slow requests (> 100 ms) | 212 [207–219] | 122 [119–142] | 136 [126–154] | 55 [54–58] | 31 [29–32] | 34 [31–36] |
| p99 ms after expiry | 710.5 [707.6–715.2] | 141.7 [137.4–161.2] | 156.1 [151.0–174.0] | 2.1 [1.2–2.9] | 2.5 [1.0–3.0] | 2.2 [1.2–2.8] |
| max ms after expiry | 1050 [1039–1059] | 218 [216–242] | 246 [237–251] | 1048 [1035–1057] | 217 [215–219] | 237 [218–249] |
| p50 ms, whole run | 1.60 [1.10–1.90] | 1.60 [1.10–2.00] | 1.50 [1.30–2.00] | 0.80 [0.30–0.90] | 0.70 [0.30–0.90] | 0.70 [0.30–0.70] |
| L1 hit % | 0 | 0 | 0 | 99.4 [99.4–99.6] | 99.4 [99.4–99.6] | 99.4 [99.4–99.6] |
| Redis commands per run | 20214 [20209–20221] | 20006 | 21196 [21081–21376] | 174 [130–179] | 118 [79–123] | 390 [386–432] |
| stale responses (of 20,000) | 0 | 0 | 0 | 2876 [2868–2885] | 2882 [2875–2889] | 2882 [2878–2891] |
| stale window ms | 0 | 0 | 0 | 4751 [4745–4761] | 4758 [4756–4775] | 4758 [4757–4760] |

Errors: 0 in all 30 runs. Lock waiters that timed out: 0. Largest lag of the load generator behind its
schedule: 20 ms.

**What the numbers say**

1. **The stampede is real.** With Redis only and no protection, one expiry sent **212** identical
   200 ms queries to PostgreSQL. With 40 pool connections they queued, so the unlucky requests waited
   up to **1.05 s**: 212 queries ÷ 40 connections × 200 ms ≈ 1.06 s, which matches.
2. **Single-flight removes 98 % of it for free.** 212 → **4** queries (one per instance), worst case
   1050 → **218 ms** (one query plus overhead), and no extra Redis commands.
3. **The Redis lock goes from 4 to 1, and costs latency and Redis traffic.** Max 218 → **246 ms**
   (+28 ms, about one 25 ms poll interval) and **+1,190 Redis commands** per expiry (20006 → 21196),
   because waiters poll.
4. **L1 cuts Redis traffic by 99 % and softens the stampede, but does not cap it.** Redis commands
   20214 → 174; p50 1.6 → 0.8 ms. Because the four L1 caches expire at different moments, only the
   first instance to miss after the Redis key expired went to the DB: 212 → **55** queries. Per
   instance in run 1: 53 / 53 / 53 / 53 with Redis only (all at 12.0 s), against 0 / 54 / 0 / 0 with L1
   (at 12.5 s); in all 5 runs a single instance sent every L1L2-none query. But
   that instance still stampeded: its worst request waited **1048 ms**, as bad as no L1 at all.
5. **L1 has a price: stale data.** After the update, about **2,880 of 20,000 responses (14 %)**
   still returned the old version, for up to **4.76 s**. With Redis only: 0.
6. **L1 + single-flight is the best row.** **1** DB query, max 217 ms, 118 Redis commands. The lock
   adds nothing here (still 1 query) except +20 ms max and 3× the Redis commands.

## 5. Recommendation

- **Always add in-process single-flight** to the cache-miss path. It cost nothing measurable here,
  and it turns "one query per request" into "one query per instance".
- **Add an L1 layer** when the data can be up to one L1 TTL out of date (here 5 s, 14 % stale
  responses after an update) and Redis traffic or Redis latency matters.
  **Do not rely on L1 alone** against a stampede. It helped here only because the instances were out
  of phase: one instance reached the empty Redis (55 queries) instead of all four (212). If all four
  L1 caches expire together, every instance misses at once, as with Redis only. An early faulty
  build did exactly that and showed no benefit from L1 (AI-LOG.md, entry 3; evidence kept in
  `results/dev/2026-12-03T15-40-20-769Z-BUG-l1-ttl-overwrite/`, not part of the results above).
- **Use a Redis lock only when instances × query cost hurts.** With 4 instances it saved 3 queries
  per expiry at +28 ms worst-case latency and +1,190 Redis commands. It pays off with many instances
  (single-flight sends one query per instance: 50 instances means 50 queries) or a very expensive
  query.
- **When not to use any of this:** cheap queries (if the DB answers in 1 ms, a stampede is just
  N fast queries), keys that are not hot, and data that must never be stale (no L1).

## 6. Limits: what would change the result

- **One machine.** The instances, Redis, PostgreSQL and the load generator share one laptop. On a real
  network every Redis call costs a network round trip, which would make L1 more valuable and the
  lock's polling more expensive. We did not measure this.
- **An artificial query.** `pg_sleep(0.2)` occupies a connection but not CPU or I/O. A real
  expensive query under a stampede would also slow *other* queries, so the baseline is if anything
  optimistic.
- **The number of queries scales with load × reload time.** At 1000 req/s and 200 ms we got
  about 212. We expect, but did not measure, that doubling either roughly doubles the baseline, while
  the protected configurations stay at one query per instance or fewer.
- **L1 phases are a modelling choice.** We assumed out-of-phase instances. In phase (deploying every
  instance at once), L1 alone gives no stampede protection.
- **Lock failure was not tested.** If the lock holder crashes, waiters wait up to the lock TTL
  (3 s here) and then all query the DB. Our runs had no crashes and no lock timeouts.
- **A single hot key and a single expiry per run.** Many keys expiring together, or traffic spikes,
  were not measured.
- **Run-to-run variation.** The baseline's DB query count moves by a few queries per run (207–219
  here; 206 in a later single check run from a fresh copy). It depends on exactly how many requests
  arrive before the first reload finishes. Compare re-runs to "about 210", not to the exact range.
- **The harness changed after this session.** A second laptop ran out of local ports, so the load
  generator now keeps at most 128 sockets per instance (AI-LOG.md, entry 9). A full re-run with that
  code (`results/2026-12-08T08-36-43-965Z/`, 30 runs, 0 errors) gave DB query medians inside the
  ranges above (213 [212–218] / 4 / 1 and 57 [55–59] / 1 / 1). Worst-case latencies moved by up to
  5 % (`L2-lock` 246 → 234 ms); Windows was also updated between the two sessions.
- **Timing noise.** Absolute latencies differ by machine, while the DB query counts should not. The
  load generator's lag is reported with every run, so a re-run can be checked against it.

## 7. Sources (all read 2026-12-03)

- Redis, *SET* command: NX, PX, KEEPTTL options. https://redis.io/docs/latest/commands/set/
- Redis, *Distributed Locks with Redis*: lock with `SET key random-value NX PX`, release only if
  the value matches. https://redis.io/docs/latest/develop/clients/patterns/distributed-locks/
- Redis, *Redis Open Source 8.10 release notes*.
  https://redis.io/docs/latest/operate/oss_and_stack/stack-with-enterprise/release-notes/redisce/redisos-8.10-release-notes/
  The exact build, **8.10.3**, is what our container reports (`redis-server --version`, also in `meta.json`).
- PostgreSQL, *Release 18.7* (released 2026-11-12). https://www.postgresql.org/docs/release/18.7.0/
  Our container reports **18.7** (`postgres --version`).
- PostgreSQL 18 documentation, *Delaying Execution* (`pg_sleep`).
  https://www.postgresql.org/docs/18/functions-datetime.html#FUNCTIONS-DATETIME-DELAY
- npm registry: `npm view redis version` → 6.4.0, `npm view pg version` → 8.23.1 (2026-12-03).
- Node.js v24.21.0: `node --version` on the test machine.
