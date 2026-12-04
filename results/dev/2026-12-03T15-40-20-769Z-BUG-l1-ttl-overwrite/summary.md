# Summary — session 2026-12-03T15-40-20-769Z

AMD Ryzen 7 260 w/ Radeon 780M Graphics, 16 logical CPUs, 23 GB · Windows_NT 10.0.26200 x64
Node v24.21.0 · Redis 8.10.3 · PostgreSQL 18.7 (Debian 18.7-1.pgdg13+5) · npm redis 6.4.0 · npm pg 8.23.1

4 instances · 1000 req/s for 20 s · update at 4 s · L2 key expires at 12 s · L1 TTL 5 s · DB query 200 ms · pool 10/instance

Each cell: median [min–max] over 1+ runs. "after expiry" = requests sent from 12 s to the end.

| metric | L2-none | L2-singleflight | L2-lock | L1L2-none | L1L2-singleflight | L1L2-lock |
|---|---:|---:|---:|---:|---:|---:|
| DB queries | 217 | 4 | 1 | 221 | 1 | 1 |
| peak DB demand | 217 | 4 | 1 | 219 | 1 | 1 |
| L1 hit % | 0.0 | 0.0 | 0.0 | 98.8 | 99.6 | 99.6 |
| L2 hit % | 98.9 | 98.9 | 98.9 | 7.5 | 26.0 | 26.0 |
| p50 ms (after expiry) | 1.0 | 1.5 | 1.3 | 0.4 | 0.3 | 0.3 |
| p95 ms (after expiry) | 1.9 | 3.7 | 2.7 | 0.9 | 0.6 | 0.5 |
| p99 ms (after expiry) | 724.8 | 141.1 | 156.6 | 719.4 | 0.9 | 0.8 |
| max ms (after expiry) | 1059 | 221 | 238 | 1050 | 216 | 218 |
| p50 ms (whole run) | 1.00 | 1.60 | 1.20 | 0.40 | 0.40 | 0.30 |
| Redis commands | 20219 | 20006 | 21227 | 462 | 76 | 373 |
| stale responses | 0 | 0 | 0 | 1007 | 2259 | 2886 |
| stale window ms | 0 | 0 | 0 | 1006 | 4760 | 4757 |
| errors | 0 | 0 | 0 | 0 | 0 | 0 |
| lock timeouts | 0 | 0 | 0 | 0 | 0 | 0 |
| max send lag ms | 4 | 8 | 6 | 4 | 8 | 8 |
