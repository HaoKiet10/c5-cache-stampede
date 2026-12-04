// Every parameter of the experiment lives here. Everything in BENCH is held
// fixed across all six configurations; only CONFIGS differ.

export const BENCH = {
  instances: 4,              // app server processes sharing one Redis + one Postgres
  basePort: 3101,            // instances listen on 3101..3104
  rate: 1000,                // requests per second, open loop, round-robin over instances
  durationMs: 20_000,        // length of one run
  updateAtMs: 4_000,         // the product is updated in the DB (and in Redis, keeping its TTL)
  expireAtMs: 12_000,        // the hot key's Redis (L2) TTL runs out
  l1TtlMs: 5_000,            // in-process cache TTL
  l1Stagger: true,           // instance i's first L1 entry lives l1TtlMs*(i+1)/instances, so the
                             //   four L1s are out of phase like servers started at different times
  l2TtlMs: 30_000,           // Redis TTL for values written after a DB load
  dbDelayMs: 200,            // cost of the "expensive" query (pg_sleep)
  dbPoolSize: 10,            // pg connections per instance
  lockTtlMs: 3_000,          // Redis lock expiry
  lockPollMs: 25,            // how often lock waiters re-read Redis
  lockWaitMaxMs: 3_000,      // after this, a waiter gives up and queries the DB itself
  requestTimeoutMs: 10_000,  // client-side timeout for one request
  redisUrl: process.env.REDIS_URL ?? 'redis://127.0.0.1:56379',
  pgUrl: process.env.PG_URL ?? 'postgres://bench:bench@127.0.0.1:55432/bench',
  cacheKey: 'product:1',
};

// 2 x 3 grid. Each comparison in REPORT.md changes exactly one of these two fields.
export const CONFIGS = [
  { id: 'L2-none', l1: false, protect: 'none' },
  { id: 'L2-singleflight', l1: false, protect: 'singleflight' },
  { id: 'L2-lock', l1: false, protect: 'lock' },
  { id: 'L1L2-none', l1: true, protect: 'none' },
  { id: 'L1L2-singleflight', l1: true, protect: 'singleflight' },
  { id: 'L1L2-lock', l1: true, protect: 'lock' },
];
