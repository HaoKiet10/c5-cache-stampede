// One app instance. GET /item returns the hot product through the cache stack.
//
//   L1: Map in this process (only when L1=on)
//   L2: Redis
//   DB: Postgres, query costs BENCH.dbDelayMs
//
// PROTECT decides what happens on an L2 miss:
//   none         every request that misses queries the DB
//   singleflight requests in THIS process share one in-flight DB load
//   lock         a Redis lock (SET NX PX) lets one request across ALL instances
//                load; the others poll Redis until the value appears
//
// Response header x-cache / body.src says where the value came from:
//   l1, l2      cache hit at that layer
//   db          this request ran a DB query
//   sf          single-flight follower: shared another request's DB load
//   lockwait    lock waiter: found the value in Redis after waiting
import http from 'node:http';
import { randomUUID } from 'node:crypto';
import pg from 'pg';
import { createClient } from 'redis';
import { BENCH } from './config.js';

const ID = Number(process.env.INSTANCE_ID ?? 0);
const PORT = BENCH.basePort + ID;
const L1_ON = process.env.L1 === 'on';
const PROTECT = process.env.PROTECT ?? 'none';
const KEY = BENCH.cacheKey;
const LOCK_KEY = `lock:${KEY}`;

const redis = createClient({ url: BENCH.redisUrl });
redis.on('error', (e) => console.error(`[inst ${ID}] redis error`, e.message));
const pool = new pg.Pool({ connectionString: BENCH.pgUrl, max: BENCH.dbPoolSize });

// ---- measurement state ----------------------------------------------------
const dbLog = []; // { req, acq, end } epoch ms: asked for a connection, got it, query done
const counts = { l1: 0, l2: 0, db: 0, sf: 0, lockwait: 0, lockTimeout: 0, errors: 0 };
const snapshot = () => ({ instance: ID, l1: L1_ON, protect: PROTECT, counts, dbLog });
if (process.send) {
  process.on('disconnect', () => process.exit(0));
  process.on('message', (message) => {
    if (message === 'stats') process.send(snapshot());
  });
}

// ---- L1 -------------------------------------------------------------------
let l1 = null; // { value, expiresAt }
let l1Fills = 0;
function l1Get() {
  if (!L1_ON || !l1) return null;
  if (Date.now() >= l1.expiresAt) { l1 = null; return null; }
  return l1.value;
}
function l1Set(value) {
  if (!L1_ON) return;
  // Several requests can fill L1 at the same moment. Only the first one sets the
  // expiry; later ones refresh the value but keep that expiry. Otherwise the
  // staggered first TTL gets overwritten and all instances fall back into phase.
  if (l1 && Date.now() < l1.expiresAt) { l1.value = value; return; }
  const ttl = (BENCH.l1Stagger && l1Fills === 0)
    ? Math.round(BENCH.l1TtlMs * (ID + 1) / BENCH.instances)
    : BENCH.l1TtlMs;
  l1Fills++;
  l1 = { value, expiresAt: Date.now() + ttl };
}

// ---- L2 + DB --------------------------------------------------------------
async function l2Get() {
  return redis.sendCommand(['GET', KEY]);
}

async function dbLoad() {
  const req = Date.now();
  const client = await pool.connect();
  const acq = Date.now();
  try {
    const { rows } = await client.query(
      'SELECT id, name, version FROM products, pg_sleep($1::float8) WHERE id = 1',
      [BENCH.dbDelayMs / 1000],
    );
    const value = JSON.stringify(rows[0]);
    dbLog.push({ req, acq, end: Date.now() });
    await redis.sendCommand(['SET', KEY, value, 'PX', String(BENCH.l2TtlMs)]);
    return value;
  } finally {
    client.release();
  }
}

// ---- protection strategies (only run on an L2 miss) -----------------------
let inflight = null;
async function loadSingleflight() {
  if (inflight) return { value: await inflight, src: 'sf' };
  inflight = dbLoad();
  try {
    return { value: await inflight, src: 'db' };
  } finally {
    inflight = null;
  }
}

const RELEASE_LUA =
  "if redis.call('GET', KEYS[1]) == ARGV[1] then return redis.call('DEL', KEYS[1]) else return 0 end";
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function loadWithLock() {
  const token = randomUUID();
  const got = await redis.sendCommand(['SET', LOCK_KEY, token, 'NX', 'PX', String(BENCH.lockTtlMs)]);
  if (got === 'OK') {
    try {
      const again = await l2Get(); // another holder may have filled it just before we locked
      if (again) return { value: again, src: 'l2' };
      return { value: await dbLoad(), src: 'db' };
    } finally {
      await redis.sendCommand(['EVAL', RELEASE_LUA, '1', LOCK_KEY, token]);
    }
  }
  const deadline = Date.now() + BENCH.lockWaitMaxMs;
  while (Date.now() < deadline) {
    await sleep(BENCH.lockPollMs);
    const v = await l2Get();
    if (v) return { value: v, src: 'lockwait' };
  }
  counts.lockTimeout++;
  return { value: await dbLoad(), src: 'db' };
}

async function getItem() {
  const fromL1 = l1Get();
  if (fromL1) return { value: fromL1, src: 'l1' };
  const fromL2 = await l2Get();
  if (fromL2) { l1Set(fromL2); return { value: fromL2, src: 'l2' }; }
  let r;
  if (PROTECT === 'singleflight') r = await loadSingleflight();
  else if (PROTECT === 'lock') r = await loadWithLock();
  else r = { value: await dbLoad(), src: 'db' };
  l1Set(r.value);
  return r;
}

// ---- HTTP -----------------------------------------------------------------
const server = http.createServer(async (req, res) => {
  try {
    if (req.url === '/item') {
      const { value, src } = await getItem();
      counts[src]++;
      const v = JSON.parse(value).version;
      res.writeHead(200, { 'content-type': 'application/json', 'x-cache': src });
      res.end(`{"v":${v},"src":"${src}"}`);
    } else if (req.url === '/stats') {
      res.writeHead(200, { 'content-type': 'application/json' });
      res.end(JSON.stringify(snapshot()));
    } else if (req.url === '/health') {
      res.writeHead(200);
      res.end('ok');
    } else {
      res.writeHead(404);
      res.end();
    }
  } catch (e) {
    counts.errors++;
    res.writeHead(500);
    res.end(String(e.message));
  }
});
server.keepAliveTimeout = 60_000;

await redis.connect();
// Open every pool connection up front so connection setup is not part of the stampede.
await Promise.all(Array.from({ length: BENCH.dbPoolSize }, () => pool.query('SELECT 1')));
server.listen(PORT, '127.0.0.1', () => {
  process.send?.({ ready: true, port: PORT });
});
