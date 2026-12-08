# Talk script

The same words are the speaker notes in the deck (each slide's notes). 738 words: about 5:36 at 140 words a minute, including about 20 s of terminal demo on slide 6. The limit is 8 minutes, so there is room for pauses.

Placeholders to replace before recording: `[team]` on slide 1.

| # | Slide | Speaker | Starts about |
|---|---|---|---|
| 1 | Two cache layers and a lock | Member 1 (23127078) | 0:00 |
| 2 | The question | Member 1 (23127078) | 0:21 |
| 3 | One expiry, 212 identical queries | Member 1 (23127078) | 0:43 |
| 4 | Six configurations, everything else held fixed | Member 2 (23127116) | 1:15 |
| 5 | How one request flows | Member 2 (23127116) | 1:42 |
| 6 | From a fresh clone to the numbers | Member 2 (23127116) | 2:13 |
| 7 | One expiry: 212 queries, or just 1 with a lock | Member 2 (23127116) | 2:46 |
| 8 | Fewer queries, and the worst wait drops from 1 s to 0.2 s | Member 2 (23127116) | 3:06 |
| 9 | Nothing is free, except single-flight | Member 2 (23127116) | 3:31 |
| 10 | L1 only softens a stampede if servers expire at different moments | Member 1 (23127078) | 3:54 |
| 11 | Start with single-flight | Member 1 (23127078) | 4:29 |
| 12 | What would change the result | Member 1 (23127078) | 4:56 |
| 13 | 212 → 4 → 1 | Member 1 (23127078) | 5:21 |

## 1. Two cache layers and a lock

**Member 1 (23127078)** · starts about 0:00 · 48 words

Hi, we are *[team]*. Our topic is C5: multi-layer caching and cache stampede. When a popular cached value expires, how many requests fall through to the database, and what does each fix cost? Short answer: 212 queries with no protection, 4 with single-flight, 1 with a Redis lock.

## 2. The question

**Member 1 (23127078)** · starts about 0:21 · 52 words

Our question, in one line. We change two switches: an in-memory cache inside each server, called L1, on or off; and what happens on a Redis miss: nothing, single-flight, or a Redis lock. We measure how many database queries one expiry causes, and what it costs: latency, Redis commands and stale responses.

## 3. One expiry, 212 identical queries

**Member 1 (23127078)** · starts about 0:43 · 76 words

Here is a stampede, measured. At 12 seconds the Redis key expires, and every request in the next fifth of a second misses and runs the same 200 millisecond query. The orange area climbs to 212 queries in flight. They drain 40 at a time, because there are only 40 database connections, so the last one finishes at 13.25 seconds. The blue line at the bottom is the same moment with a Redis lock: one query.

## 4. Six configurations, everything else held fixed

**Member 2 (23127116)** · starts about 1:15 · 63 words

Our experiment is a 2 by 3 grid. Rows: Redis only, or an L1 memory cache in front of it. Columns: what happens on a Redis miss. Top left is the baseline, and every step right or down changes exactly one switch. Everything in the bottom strip is the same in every run. Each configuration ran five times, and we report the median.

## 5. How one request flows

**Member 2 (23127116)** · starts about 1:42 · 72 words

This is one request's path. The load generator sends 1000 requests a second, round-robin to four Node servers. First, each server checks its own L1 copy, which lives 5 seconds. On a miss it asks Redis, shared by all four; that is also where the lock lives. Only if Redis misses too does it query PostgreSQL, and then it writes the result back into Redis. The stampede happens on that orange arrow.

## 6. From a fresh clone to the numbers

**Member 2 (23127116)** · starts about 2:13 · 30 words

Anyone can re-run this with three commands. *[Switch to the terminal and show npm run measure running for a few seconds.]* Each line is one 20-second run, and db is the number of database queries: 212, then 4, then 1. Thirty runs, zero errors.

## 7. One expiry: 212 queries, or just 1 with a lock

**Member 2 (23127116)** · starts about 2:46 · 47 words

Our headline. With Redis only, one expiry sent a median of 212 queries to the database, between 207 and 219 across five runs. Single-flight: exactly 4, one per server. A Redis lock: exactly 1. The bars share one scale, so the 4 and the 1 barely show.

## 8. Fewer queries, and the worst wait drops from 1 s to 0.2 s

**Member 2 (23127116)** · starts about 3:06 · 58 words

All six configurations. The baseline, in orange: 212 queries and a one-second worst case. Single-flight and the lock both cut the slowest request to about one query time, 220 to 250 milliseconds. The best row, in blue, is L1 plus single-flight: 1 query, 217 milliseconds, and 118 Redis commands. Its price is in the last column: stale responses.

## 9. Nothing is free, except single-flight

**Member 2 (23127116)** · starts about 3:31 · 54 words

Each fix has a price. The lock adds about 28 milliseconds and 1,200 Redis commands, because waiting requests poll Redis. L1 serves stale data: 14 percent of responses were the old version, for almost 5 seconds after an update. And L1 alone does not cap the stampede: one request still waited over a second.

## 10. L1 only softens a stampede if servers expire at different moments

**Member 1 (23127078)** · starts about 3:54 · 81 words

So why does L1 help? With Redis only, all four servers miss at 12 seconds, about 53 queries each. With L1, only server 2's cache ran out while Redis was empty, so only server 2 stampeded: 55 queries, and zero from the others, because it refilled Redis before their caches expired. The catch: if all servers start together, their caches expire together, and L1 alone does not help. Our first build had exactly that bug; it is in our AI log.

## 11. Start with single-flight

**Member 1 (23127078)** · starts about 4:29 · 63 words

Our recommendation. Always add single-flight: it removed 98 percent of the stampede at no measurable cost. Add L1 if your data may be a few seconds stale. Add a Redis lock only when servers times query cost really hurts: with 4 servers it saved 3 queries for 28 milliseconds. And for cheap queries, or keys that are not hot, skip all of it.

## 12. What would change the result

**Member 1 (23127078)** · starts about 4:56 · 58 words

What could change this. Everything ran on one laptop. Our slow query is a sleep, not real database work. We tested one key, one load and one query cost, assumed the caches are out of phase, and never crashed the lock holder. And the baseline moves a few queries per run, so expect about 210, not exactly 212.

## 13. 212 → 4 → 1

**Member 1 (23127078)** · starts about 5:21 · 36 words

To sum up: 212, 4, 1. Single-flight first, L1 if a few seconds of stale data is fine, and a lock only at scale. Everything is in our repository, and one command re-runs it. Thank you.
