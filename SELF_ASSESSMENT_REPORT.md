# Self-assessment — SEMINAR, topic C5 (multi-layer caching and cache stampede)

Submitted by: 23127078 — Quách Châu Hạo Kiệt

Submitted by: 23127116 — Nguyễn Quang Thái

Total we claim: 90 / 100

| Criterion | Max | We claim | Evidence |
|---|---:|---:|---|
| The question and the baseline | 15 | 14 | REPORT.md §1 (question, metric, unit), §2 "Held fixed", §3 (2 × 3 grid: each comparison changes one switch) |
| The measurement re-runs | 30 | 27 | README.md "From a fresh clone"; `npm run measure`; `results/2026-12-03T15-45-49-808Z/` (5 runs × 6 configs, raw `requests.ndjson.gz` + `server-stats.json`); `npm run summarize` recomputes every table number from raw files; re-runs with the fixed harness in `results/2026-12-08T08-36-43-965Z/` and, on the second laptop, `results/2026-12-08T08-10-15-432Z/` and `results/2026-12-13T05-02-17-647Z/` (AI-LOG.md entries 9–10) |
| Findings and recommendation | 20 | 18 | REPORT.md §4 "What the numbers say", §5 Recommendation (incl. when not to use), §6 Limits |
| The talk | 15 | 13 | TALK.md link (https://youtu.be/037FdsDmfUo, 7:14); question at 0:30, measurement log shown at 2:50, headline number at 3:15 (212 [207–219] → 4 → 1 queries), recommendation at 5:50; 23127078 presents 0:00–1:37 and 5:02–7:14, 23127116 presents 1:37–5:02; slide numbers on every slide |
| Sources and facts | 10 | 9 | REPORT.md §7 (official docs and release notes, read 2026-12-03); versions also recorded by the run itself in `meta.json` |
| AI-LOG.md | 10 | 9 | AI-LOG.md entries 1–2 (wrong facts caught), entry 3 (benchmark measured the wrong thing; evidence in `results/dev/…-BUG-l1-ttl-overwrite/`), entries 9–10 (harness failed on a second laptop; fix and re-checks) |

## What we did not manage

- Redis, PostgreSQL and the four app instances all ran on one machine, so there is no real network
  between them.
- On the second laptop the fixed harness completes with zero errors, but its send lag often exceeded
  20 ms, so the tail latencies there are not comparable with the reported session (AI-LOG.md
  entry 10). We did not find out why.
- Lock-holder crash was not tested (REPORT.md §6).
- The effect of load rate and query cost was not swept; only 1000 req/s and 200 ms were measured.
- The talk shows the log of the measurement, not a live run, and is voice over slides without a webcam.

## What we would do differently

Run the study on the second laptop on the first day, not at the end. The harness ran out of local
ports there (AI-LOG.md entry 9), and we found it only when re-checking before submission, after the
reported numbers were already in the report and the slides.
