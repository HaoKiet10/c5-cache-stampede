# Summary — session 2026-12-03T15-44-25-655Z

AMD Ryzen 7 260 w/ Radeon 780M Graphics, 16 logical CPUs, 23 GB · Windows_NT 10.0.26200 x64
Node v24.21.0 · Redis 8.10.3 · PostgreSQL 18.7 (Debian 18.7-1.pgdg13+5) · npm redis 6.4.0 · npm pg 8.23.1

4 instances · 1000 req/s for 20 s · update at 4 s · L2 key expires at 12 s · L1 TTL 5 s · DB query 200 ms · pool 10/instance

Each cell: median [min–max] over 1+ runs. "after expiry" = requests sent from 12 s to the end.

| metric | L1L2-singleflight |
|---|---:|
| DB queries | 1 |
| peak DB demand | 1 |
| slow requests (>100 ms) | 30 |
| L1 hit % | 99.6 |
| L2 hit % | 29.9 |
| p50 ms (after expiry) | 0.3 |
| p95 ms (after expiry) | 0.5 |
| p99 ms (after expiry) | 0.7 |
| max ms (after expiry) | 214 |
| p50 ms (whole run) | 0.30 |
| Redis commands | 80 |
| stale responses | 2883 |
| stale window ms | 4758 |
| errors | 0 |
| lock timeouts | 0 |
| max send lag ms | 4 |
