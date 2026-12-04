# Self-assessment

> DRAFT: check this against the template on Classroom and fill in the marks after recording the
> talk. Claimed marks below are suggestions; adjust them honestly. The honesty adjustment penalises a
> claim more than 10 points above the real mark.

Team: <ID1>, <ID2>, <ID3> · Zip name: `<ID1>-<ID2>-<ID3>_<total>.zip`

| # | Criterion | Max | Claimed | Evidence |
|---|---|---:|---:|---|
| 1 | The question and the baseline | 15 | 14 | REPORT.md §1 (question, metric, unit), §2 "Held fixed", §3 (2 × 3 grid: each comparison changes one switch) |
| 2 | The measurement re-runs | 30 | 27 | README.md "From a fresh clone"; `npm run measure`; `results/2026-12-03T15-45-49-808Z/` (5 runs × 6 configs, raw `requests.ndjson.gz` + `server-stats.json`); `npm run summarize` recomputes every table number from raw files |
| 3 | Findings and recommendation | 20 | 18 | REPORT.md §4 "What the numbers say", §5 Recommendation (incl. when not to use), §6 Limits |
| 4 | The talk | 15 | <fill in> | TALK.md link; question at <mm:ss>, measurement shown at <mm:ss>, headline number at <mm:ss>, recommendation at <mm:ss> |
| 5 | Sources and facts | 10 | 9 | REPORT.md §7 (official docs and release notes, read 2026-12-03); versions also recorded by the run itself in `meta.json` |
| 6 | AI-LOG.md | 10 | 9 | AI-LOG.md entries 1–2 (wrong facts caught), entry 3 (benchmark measured the wrong thing; evidence in `results/dev/…-BUG-l1-ttl-overwrite/`) |
| | **Total** | **100** | **<sum>** | |

## What we did not manage

- Only one machine: no real network between instances, Redis and PostgreSQL.
- Lock-holder crash was not tested (REPORT.md §6).
- The effect of load rate and query cost was not swept; only 1000 req/s and 200 ms were measured.
- <add anything else, e.g. if not every member presents in the recording>
