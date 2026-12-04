# AI-LOG

## Tools

| Tool | Used for |
|---|---|
| Claude Code (model: Claude Opus 5.5), desktop app | Choosing and narrowing the question; designing the 2 × 3 experiment; writing `src/` (server, load generator, runner, analysis), `docker-compose.yml`, README.md and first drafts of REPORT.md and the slides; looking up versions |
| *(team: add any other tool you used, e.g. for slides or the recording, or write "Tool: none")* | |

Everything the assistant wrote was run and checked by us. The entries below are the places where it
was wrong, or where we changed or rejected what it proposed.

## Changed / Rejected

### 1. Wrong fact: the version of the `redis` npm client (Changed)
- **What the assistant said:** a web-search summary it relied on stated that the latest `redis`
  package on npm is 5.5.6.
- **How we caught it:** we asked npm directly: `npm view redis version` returned **6.4.0**
  (checked 2026-12-03).
- **What we did:** pinned `redis` 6.4.0 in `package.json`, and record the installed version in every
  session's `meta.json`. The API we use (`sendCommand` with raw arrays) was chosen so it does not
  depend on option-object syntax that changed between major versions.

### 2. Out-of-date fact: the latest PostgreSQL minor release (Changed)
- **What the assistant said:** from search results, PostgreSQL 18.6 was the latest minor release.
- **How we caught it:** the `postgres:18` image we pulled reports `postgres (PostgreSQL) 18.7`
  (`docker run --rm postgres:18 postgres --version`, 2026-12-03). The search results predated the
  November release.
- **What we did:** pinned the image by digest and cite the version the container itself reports.

### 3. A benchmark that measured the wrong thing: L1 phases (Changed)
- **What happened:** the first full pass reported 221 DB queries for `L1L2-none` against 217 for
  `L2-none`, as if the L1 layer gave no protection, while its stale window (1006 ms) did not match
  the other L1 configurations (about 4760 ms).
- **How we caught it:** per-instance DB counts were 56 / 55 / 55 / 55 and every instance's first DB
  query came at the same moment (≈15.0 s): all four L1 caches had expired together. The code meant
  to start them out of phase (`l1Stagger`) set a short TTL on the first L1 fill, but concurrent
  fills at start-up overwrote it with the normal 5 s TTL, so the stagger only worked by luck.
- **What we did:** a fill that arrives while L1 still holds a valid entry now refreshes the value
  but keeps the existing expiry (`src/server.js`, `l1Set`). Re-run: `L1L2-none` → 55–56 DB queries
  from a single instance. The final 30-run session (`results/2026-12-03T15-45-49-808Z/`) confirms it:
  `L1L2-none` 55 [54–58] queries, all from one instance in every run (run 1: 0 / 54 / 0 / 0). The
  numbers above (221, 217, 1006 ms, 56 / 55 / 55 / 55) are from the faulty run only. The faulty session is kept as evidence in
  `results/dev/2026-12-03T15-40-20-769Z-BUG-l1-ttl-overwrite/`. It also became a finding:
  REPORT.md discusses what happens when instances *are* in phase.

### 4. Rejected: one app process (team decision)
- **Proposed:** a single server process comparing "no protection" with "Redis lock".
- **Why rejected:** with one process, in-process single-flight also gets the DB down to one query
  with no Redis round trips, so the Redis lock would look pointless. Real deployments run several
  instances. **Changed** to 4 instances and added single-flight as its own configuration.

### 5. Rejected: an "L1" that did not cache (team decision)
- **Proposed:** the first design used in-process memory only to merge concurrent requests, and
  did not measure hit rate, which is the first metric the topic lists.
- **Changed:** L1 is a real cache layer with its own TTL; the study is a 2 × 3 grid (L1 off/on ×
  none/single-flight/lock) and reports hit rate per layer.

### 6. Changed: resetting Redis between runs
- **Proposed:** `FLUSHALL` before every run.
- **Why changed:** on our machine another project's Redis was already listening on 6379. If our
  container had failed to start, the runner would have connected to that Redis and wiped it.
  Now the study uses its own port (56379) and deletes only its own two keys.

### 7. Changed: which latency number to headline
- p95 latency after expiry was ≈1 ms in every configuration, because the stampede affects only
  about 1 % of requests. We added "slow requests (> 100 ms)" and report p99 and max, which is
  where the stampede is visible.

### 8. Rejected: a "crash" that was not one
- During testing the runner exited with code 255 after one run. The assistant first suspected the
  app ports not being released between runs. The real cause was our own command,
  `npm run measure | Select-Object -First 9`, which stops the PowerShell pipeline and kills the
  process. No code change; a warning was added to README.md.
