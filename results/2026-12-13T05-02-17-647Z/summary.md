# Summary — session 2026-12-13T05-02-17-647Z

AMD Ryzen 7 7730U with Radeon Graphics         , 16 logical CPUs, 15 GB · Windows_NT 10.0.26300 x64
Node v22.16.0 · Redis 8.10.3 · PostgreSQL 18.7 (Debian 18.7-1.pgdg13+5) · npm redis 6.4.0 · npm pg 8.23.1

4 instances · 1000 req/s for 20 s · update at 4 s · L2 key expires at 12 s · L1 TTL 5 s · DB query 200 ms · pool 10/instance

Each cell: median [min–max] over 1+ runs. "after expiry" = requests sent from 12 s to the end.

| metric | L2-none | L2-singleflight | L2-lock | L1L2-none | L1L2-singleflight | L1L2-lock |
|---|---:|---:|---:|---:|---:|---:|
| DB queries | 204 | 4 | 1 | 59 | 1 | 1 |
| peak DB demand | 204 | 4 | 1 | 59 | 1 | 1 |
| slow requests (>100 ms) | 204 | 139 | 158 | 59 | 32 | 35 |
| L1 hit % | 0.0 | 0.0 | 0.0 | 99.4 | 99.4 | 99.4 |
| L2 hit % | 99.0 | 98.9 | 99.0 | 47.8 | 50.4 | 53.3 |
| p50 ms (after expiry) | 1.2 | 2.0 | 1.9 | 1.6 | 1.1 | 1.1 |
| p95 ms (after expiry) | 2.9 | 3.0 | 3.1 | 4.0 | 1.7 | 1.8 |
| p99 ms (after expiry) | 670.6 | 152.0 | 179.7 | 11.3 | 2.7 | 2.9 |
| max ms (after expiry) | 986 | 222 | 248 | 1086 | 220 | 249 |
| p50 ms (whole run) | 1.60 | 1.80 | 1.80 | 1.70 | 1.20 | 1.20 |
| Redis commands | 20206 | 20006 | 21213 | 174 | 118 | 422 |
| stale responses | 0 | 0 | 0 | 2894 | 2885 | 2888 |
| stale window ms | 0 | 0 | 0 | 4761 | 4753 | 4763 |
| errors | 0 | 0 | 0 | 0 | 0 | 0 |
| lock timeouts | 0 | 0 | 0 | 0 | 0 | 0 |
| max send lag ms | 61 | 20 | 16 | 60 | 15 | 15 |
