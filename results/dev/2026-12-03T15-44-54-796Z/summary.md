# Summary — session 2026-12-03T15-44-54-796Z

AMD Ryzen 7 260 w/ Radeon 780M Graphics, 16 logical CPUs, 23 GB · Windows_NT 10.0.26200 x64
Node v24.21.0 · Redis 8.10.3 · PostgreSQL 18.7 (Debian 18.7-1.pgdg13+5) · npm redis 6.4.0 · npm pg 8.23.1

4 instances · 1000 req/s for 20 s · update at 4 s · L2 key expires at 12 s · L1 TTL 5 s · DB query 200 ms · pool 10/instance

Each cell: median [min–max] over 1+ runs. "after expiry" = requests sent from 12 s to the end.

| metric | L1L2-none | L1L2-lock |
|---|---:|---:|
| DB queries | 55 | 1 |
| peak DB demand | 54 | 1 |
| slow requests (>100 ms) | 55 | 35 |
| L1 hit % | 99.6 | 99.6 |
| L2 hit % | 28.6 | 29.9 |
| p50 ms (after expiry) | 0.3 | 0.3 |
| p95 ms (after expiry) | 0.6 | 0.5 |
| p99 ms (after expiry) | 0.8 | 0.7 |
| max ms (after expiry) | 1036 | 237 |
| p50 ms (whole run) | 0.30 | 0.30 |
| Redis commands | 134 | 387 |
| stale responses | 2879 | 2880 |
| stale window ms | 4755 | 4752 |
| errors | 0 | 0 |
| lock timeouts | 0 | 0 |
| max send lag ms | 4 | 4 |
