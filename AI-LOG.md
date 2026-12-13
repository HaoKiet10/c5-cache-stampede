# AI-LOG

## Tools

| Tool | Used for |
|---|---|
| Claude Code (model: Claude Opus 5.5), desktop app | Choosing and narrowing the question; designing the 2 × 3 experiment; writing `src/` (server, load generator, runner, analysis), `docker-compose.yml`, README.md and first drafts of REPORT.md and the slides; looking up versions |
| OpenAI Codex, desktop app | Diagnosed the Windows benchmark failure, changed the load harness, and checked the updated project and slide export on 2026-12-13 |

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

### 9. A harness that only worked on one machine: running out of local ports (Changed)
- **What happened:** the load generator and runner the assistant wrote ran 30 runs with 0 errors on
  the first laptop (Ryzen 7 260, Node 24.21). On the second member's laptop (Ryzen 7 7730U,
  Node 22.16) the first three runs matched ours (211 / 4 / 1 DB queries), then the run broke down:
  the generator's send lag rose from about 16 ms to **1,700–2,600 ms**, single runs showed
  **142, 178 and 404 request errors**, and after 13 runs `npm run measure` crashed with
  `connect EADDRINUSE 127.0.0.1:3101` in `src/measure.js` while fetching `/stats`.
- **How we caught it:** by re-running the study on a second machine before turning it in, as a
  grader or the red team would. The `lag` and `err` columns showed the numbers were invalid before the
  crash. `connect EADDRINUSE` occurred while Windows was opening an outgoing connection to port
  3101. Local TCP port exhaustion was a plausible cause: every run starts a new load process with up
  to 1,024 sockets per instance; when it exits, Windows keeps each closed socket's port reserved for
  a few minutes, so reserved ports piled up across runs. *(We did not count the reserved ports,
  so this cause is likely but not confirmed; it also does not fully explain why the stall began as
  early as run 4.)*
- **What we did:** the load generator now keeps at most 128 sockets per instance; requests that wait
  for a socket still count that wait in their latency, so a slow server cannot hide it
  (`src/load.js`). The runner reads each instance's statistics over the existing parent–child
  process channel instead of opening a new HTTP connection (`src/measure.js`, `src/server.js`), so
  that step cannot fail for lack of ports. README.md explains the two kinds of `EADDRINUSE`.
- **Checked:** a full re-run with the fixed harness on the first laptop
  (`results/2026-12-08T08-36-43-965Z/`, 30 runs) had 0 errors and a send lag of at most 26 ms. The
  DB query counts reproduce: 213 [212–218] / 4 / 1 without L1 and 57 [55–59] / 1 / 1 with L1,
  against 212 [207–219] / 4 / 1 and 55 [54–58] / 1 / 1 reported. Latencies moved by a few percent,
  and some fall just outside the reported ranges (for example `L1L2-none` max 1074 ms against
  1035–1057 ms). Windows was also updated between the two sessions (build 26200 → 26300), so that
  shift cannot be put down to the fix alone. See entry 10 for the checks on the second laptop.

### 10. Follow-up: the fixed harness on the second laptop (2026-12-13)

- **What Codex did:** fast-forwarded `main` from `67b25f4` to `f517538`, checked JavaScript
  syntax and installed dependency versions, and ran `npm run measure:quick` against the Compose
  Redis and PostgreSQL services. The pulled changes were to the slide and talk materials and the
  self-assessment. Codex inspected page 2 of the exported PDF and confirmed the highlights appear
  inline. The six claimed marks in the self-assessment add up to 90/100. The recording itself was
  not reviewed.
- **What we observed:** on the Ryzen 7 7730U laptop with Node 22.16.0, the quick check
  (`results/2026-12-13T05-02-17-647Z/`, local output) completed all six configurations with
  120,000 requests, zero request errors and zero lock timeouts. DB query counts were
  204 / 4 / 1 without L1 and 59 / 1 / 1 with L1.
- **Limit:** maximum send lag was 61 ms. Two of six runs exceeded the README's 20 ms comparison
  threshold, so this is a functional check. A prior full run of the fixed harness on the same
  laptop (`results/2026-12-08T08-10-15-432Z/`, local output) also completed all 30 runs with
  zero request errors, but 19 of 30 runs exceeded 20 ms and maximum lag reached 2,423 ms.
  These sessions verify completion with the fixed harness. They leave the tail-latency comparison
  on that laptop unresolved.
