# Talk script

The same words are the speaker notes in the deck (each slide's notes). 932 words: about 6:39 at 140 words a minute. The limit is 8 minutes, so there is room for pauses.

Each slide opens with a line that ties it to the one before, and the speaker changes twice, after slide 3 and after slide 9, each time with a handover line. Slide 6 shows the measurement log, which the brief accepts in place of a live run.

Placeholder to replace before recording: `[team]` on slide 1.

| # | Slide | Speaker | Starts about |
|---|---|---|---|
| 1 | Two cache layers and a lock | Member 1 (23127078) | 0:00 |
| 2 | The question | Member 1 (23127078) | 0:28 |
| 3 | One expiry, 212 identical queries | Member 1 (23127078) | 0:56 |
| 4 | Six configurations, everything else held fixed | Member 2 (23127116) | 1:36 |
| 5 | How one request flows | Member 2 (23127116) | 2:06 |
| 6 | From a fresh clone to the numbers | Member 2 (23127116) | 2:43 |
| 7 | One expiry: 212 queries, or just 1 with a lock | Member 2 (23127116) | 3:05 |
| 8 | Fewer queries, and the worst wait drops from 1 s to 0.2 s | Member 2 (23127116) | 3:30 |
| 9 | Nothing is free, except single-flight | Member 2 (23127116) | 4:04 |
| 10 | L1 only softens a stampede if servers expire at different moments | Member 1 (23127078) | 4:36 |
| 11 | Start with single-flight | Member 1 (23127078) | 5:16 |
| 12 | What would change the result | Member 1 (23127078) | 5:49 |
| 13 | 212 → 4 → 1 | Member 1 (23127078) | 6:17 |

## Read straight through

Use this to rehearse or record: the same text with no headings. `[n]` marks where slide n comes up.

**Member 1 (23127078):** `[1]` Hi, we are *[team]*, and our topic is C5: multi-layer caching and cache stampede. The question on this slide is simple: when one popular cached value expires, how many requests fall through to the database? With no protection, 212. In the next few minutes we show where that number comes from, and how two small fixes bring it down to 4, and then to 1.

`[2]` To make that precise, here is the question in one line. We change two switches. First, an in-memory cache inside each server, called L1: on or off. Second, what a server does when Redis misses: nothing, single-flight, or a Redis lock. For each combination we count the database queries that one expiry causes, and we measure what the fix costs: latency, Redis commands and stale responses.

`[3]` Before any fix, here is what a stampede actually looks like. At 12 seconds the Redis key expires, and every request in the next fifth of a second misses and runs the same 200 millisecond query. The orange area climbs to 212 queries in flight. They drain 40 at a time, because there are only 40 database connections, so the last one finishes at 13.25 seconds. The blue line at the bottom is the same moment with a Redis lock: just one query. Now my teammate will show how we measured this.

**Member 2 (23127116):** `[4]` Thanks. To get numbers we can compare, we built a 2 by 3 grid. The rows are Redis only, or an L1 cache in front of it. The columns are what happens on a Redis miss. Top left is the baseline, and every step right or down changes exactly one switch. Everything in the bottom strip stays the same in every run, and each configuration ran five times; we report the median.

`[5]` All six configurations run on the same system, so here is the path one request takes. The load generator sends 1000 requests a second, round-robin to four Node servers. Each server first checks its own L1 copy, which lives 5 seconds. On a miss it asks Redis, which all four share, and which is also where the lock lives. Only if Redis misses too does it query PostgreSQL, and then it writes the result back into Redis. That orange arrow is where the stampede happens.

`[6]` And this is how we ran it. Anyone can repeat it with three commands. Here is the log from our measurement: each line is one 20-second run, and db is the number of database queries. You can already see 212, then 4, then 1. Thirty runs in total, with zero errors.

`[7]` So what did those thirty runs show? This is our headline. With Redis only, one expiry sent a median of 212 queries to the database, between 207 and 219 across five runs. With single-flight, exactly 4: one per server. With a Redis lock, exactly 1. The bars share one scale, so the 4 and the 1 barely show.

`[8]` That was the Redis-only row. Here are all six configurations. The baseline, in orange, has 212 queries and a one-second worst case. Single-flight and the lock both cut the slowest request to about one query time, 220 to 250 milliseconds. Notice the L1 row with no protection: 55 queries, not 212; we come back to that. The best row, in blue, is L1 plus single-flight: 1 query, 217 milliseconds and 118 Redis commands. But look at the last column: stale responses.

`[9]` Which brings us to the costs, because each fix has a price. The lock adds about 28 milliseconds and 1,200 Redis commands, because waiting requests poll Redis. L1 serves stale data: 14 percent of responses were the old version, for almost 5 seconds after an update. And L1 alone does not cap the stampede: one request still waited over a second. I'll hand back to my teammate to explain why L1 helped at all.

**Member 1 (23127078):** `[10]` Thanks. So if L1 alone does not cap the stampede, why did it cut 212 queries to 55? With Redis only, all four servers miss at 12 seconds, about 53 queries each. With L1, only server 2's cache ran out while Redis was empty, so only server 2 stampeded, and the others sent zero, because server 2 refilled Redis before their caches expired. The catch: if all servers start together, their caches expire together, and L1 alone does not help. Our first build had exactly that bug; it is in our AI log.

`[11]` Putting the numbers and the costs together, here is our recommendation. Always add single-flight: it removed 98 percent of the stampede at no measurable cost. Add L1 if your data may be a few seconds stale. Add a Redis lock only when the number of servers times the query cost really hurts: with 4 servers it saved just 3 queries, for 28 milliseconds. And for cheap queries, or keys that are not hot, skip all of it.

`[12]` Before you apply that, here is what could change the result. Everything ran on one laptop. Our slow query is a sleep, not real database work. We tested one key, one load and one query cost, assumed the caches are out of phase, and never crashed the lock holder. And the baseline moves a few queries per run, so expect about 210, not exactly 212.

`[13]` To sum up: one expiry cost 212 queries with no protection, 4 with single-flight, and 1 with a lock. So start with single-flight, add L1 if a few seconds of stale data is fine, and use a lock only at scale. Everything is in our repository, and one command re-runs it. Thank you.

## Slide by slide

## 1. Two cache layers and a lock

**Member 1 (23127078)** · starts about 0:00 · 65 words

Hi, we are *[team]*, and our topic is C5: multi-layer caching and cache stampede. The question on this slide is simple: when one popular cached value expires, how many requests fall through to the database? With no protection, 212. In the next few minutes we show where that number comes from, and how two small fixes bring it down to 4, and then to 1.

## 2. The question

**Member 1 (23127078)** · starts about 0:28 · 66 words

To make that precise, here is the question in one line. We change two switches. First, an in-memory cache inside each server, called L1: on or off. Second, what a server does when Redis misses: nothing, single-flight, or a Redis lock. For each combination we count the database queries that one expiry causes, and we measure what the fix costs: latency, Redis commands and stale responses.

## 3. One expiry, 212 identical queries

**Member 1 (23127078)** · starts about 0:56 · 92 words

Before any fix, here is what a stampede actually looks like. At 12 seconds the Redis key expires, and every request in the next fifth of a second misses and runs the same 200 millisecond query. The orange area climbs to 212 queries in flight. They drain 40 at a time, because there are only 40 database connections, so the last one finishes at 13.25 seconds. The blue line at the bottom is the same moment with a Redis lock: just one query. Now my teammate will show how we measured this.

## 4. Six configurations, everything else held fixed

**Member 2 (23127116)** · starts about 1:36 · 72 words

Thanks. To get numbers we can compare, we built a 2 by 3 grid. The rows are Redis only, or an L1 cache in front of it. The columns are what happens on a Redis miss. Top left is the baseline, and every step right or down changes exactly one switch. Everything in the bottom strip stays the same in every run, and each configuration ran five times; we report the median.

## 5. How one request flows

**Member 2 (23127116)** · starts about 2:06 · 85 words

All six configurations run on the same system, so here is the path one request takes. The load generator sends 1000 requests a second, round-robin to four Node servers. Each server first checks its own L1 copy, which lives 5 seconds. On a miss it asks Redis, which all four share, and which is also where the lock lives. Only if Redis misses too does it query PostgreSQL, and then it writes the result back into Redis. That orange arrow is where the stampede happens.

## 6. From a fresh clone to the numbers

**Member 2 (23127116)** · starts about 2:43 · 51 words

And this is how we ran it. Anyone can repeat it with three commands. Here is the log from our measurement: each line is one 20-second run, and db is the number of database queries. You can already see 212, then 4, then 1. Thirty runs in total, with zero errors.

## 7. One expiry: 212 queries, or just 1 with a lock

**Member 2 (23127116)** · starts about 3:05 · 58 words

So what did those thirty runs show? This is our headline. With Redis only, one expiry sent a median of 212 queries to the database, between 207 and 219 across five runs. With single-flight, exactly 4: one per server. With a Redis lock, exactly 1. The bars share one scale, so the 4 and the 1 barely show.

## 8. Fewer queries, and the worst wait drops from 1 s to 0.2 s

**Member 2 (23127116)** · starts about 3:30 · 81 words

That was the Redis-only row. Here are all six configurations. The baseline, in orange, has 212 queries and a one-second worst case. Single-flight and the lock both cut the slowest request to about one query time, 220 to 250 milliseconds. Notice the L1 row with no protection: 55 queries, not 212; we come back to that. The best row, in blue, is L1 plus single-flight: 1 query, 217 milliseconds and 118 Redis commands. But look at the last column: stale responses.

## 9. Nothing is free, except single-flight

**Member 2 (23127116)** · starts about 4:04 · 74 words

Which brings us to the costs, because each fix has a price. The lock adds about 28 milliseconds and 1,200 Redis commands, because waiting requests poll Redis. L1 serves stale data: 14 percent of responses were the old version, for almost 5 seconds after an update. And L1 alone does not cap the stampede: one request still waited over a second. I'll hand back to my teammate to explain why L1 helped at all.

## 10. L1 only softens a stampede if servers expire at different moments

**Member 1 (23127078)** · starts about 4:36 · 93 words

Thanks. So if L1 alone does not cap the stampede, why did it cut 212 queries to 55? With Redis only, all four servers miss at 12 seconds, about 53 queries each. With L1, only server 2's cache ran out while Redis was empty, so only server 2 stampeded, and the others sent zero, because server 2 refilled Redis before their caches expired. The catch: if all servers start together, their caches expire together, and L1 alone does not help. Our first build had exactly that bug; it is in our AI log.

## 11. Start with single-flight

**Member 1 (23127078)** · starts about 5:16 · 77 words

Putting the numbers and the costs together, here is our recommendation. Always add single-flight: it removed 98 percent of the stampede at no measurable cost. Add L1 if your data may be a few seconds stale. Add a Redis lock only when the number of servers times the query cost really hurts: with 4 servers it saved just 3 queries, for 28 milliseconds. And for cheap queries, or keys that are not hot, skip all of it.

## 12. What would change the result

**Member 1 (23127078)** · starts about 5:49 · 65 words

Before you apply that, here is what could change the result. Everything ran on one laptop. Our slow query is a sleep, not real database work. We tested one key, one load and one query cost, assumed the caches are out of phase, and never crashed the lock holder. And the baseline moves a few queries per run, so expect about 210, not exactly 212.

## 13. 212 → 4 → 1

**Member 1 (23127078)** · starts about 6:17 · 53 words

To sum up: one expiry cost 212 queries with no protection, 4 with single-flight, and 1 with a lock. So start with single-flight, add L1 if a few seconds of stale data is fine, and use a lock only at scale. Everything is in our repository, and one command re-runs it. Thank you.
