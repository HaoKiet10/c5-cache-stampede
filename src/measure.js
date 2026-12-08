// npm run measure  [-- --runs 5] [-- --configs L2-none,L1L2-lock]
//
// For each repetition and each of the six configurations:
//   1. reset Redis and the product row
//   2. start 4 app instances in that configuration
//   3. put the product in Redis with a TTL that ends at T0 + expireAtMs
//   4. send steady open-loop traffic for durationMs; at T0 + updateAtMs update
//      the product in the DB and in Redis (keeping the TTL)
//   5. collect every request and every DB query, write them under results/
// Configurations are rotated between repetitions so slow drift of the machine
// does not always hit the same configuration.
import { fork, execSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import pg from 'pg';
import { createClient } from 'redis';
import { BENCH, CONFIGS } from './config.js';
import { analyzeRun, readRequests } from './analyze.js';
import { summarize } from './summarize.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const args = process.argv.slice(2);
const arg = (name, def) => {
  const i = args.indexOf(`--${name}`);
  return i >= 0 ? args[i + 1] : def;
};
const RUNS = Number(arg('runs', 5));
const ONLY = arg('configs', null)?.split(',');
const configs = ONLY ? CONFIGS.filter((c) => ONLY.includes(c.id)) : CONFIGS;

const session = new Date().toISOString().replace(/[:.]/g, '-');
const sessionDir = path.join(ROOT, 'results', session);
fs.mkdirSync(sessionDir, { recursive: true });

const redis = createClient({ url: BENCH.redisUrl });
await redis.connect();
const db = new pg.Client({ connectionString: BENCH.pgUrl });
await db.connect();

// ---- machine and versions, recorded once per session -----------------------
const info = await redis.sendCommand(['INFO', 'server']);
const redisVersion = /redis_version:(\S+)/.exec(info)?.[1];
const pgVersion = (await db.query('SHOW server_version')).rows[0].server_version;
let dockerVersion = null;
try { dockerVersion = execSync('docker version --format "{{.Server.Version}}"').toString().trim(); } catch {}
const pkg = (n) => JSON.parse(fs.readFileSync(path.join(ROOT, 'node_modules', n, 'package.json'), 'utf8')).version;
const meta = {
  session,
  startedAt: new Date().toISOString(),
  runs: RUNS,
  configs: configs.map((c) => c.id),
  bench: BENCH,
  machine: {
    platform: `${os.type()} ${os.release()} ${os.arch()}`,
    cpu: os.cpus()[0].model,
    logicalCpus: os.cpus().length,
    memGB: Math.round(os.totalmem() / 2 ** 30),
  },
  versions: { node: process.version, redis: redisVersion, postgres: pgVersion, docker: dockerVersion, npmRedis: pkg('redis'), npmPg: pkg('pg') },
};
fs.writeFileSync(path.join(sessionDir, 'meta.json'), JSON.stringify(meta, null, 2));
console.log(`session ${session}`);
console.log(`node ${meta.versions.node} · redis ${redisVersion} · postgres ${pgVersion} · ${meta.machine.cpu}`);
console.log(`${RUNS} run(s) x ${configs.length} config(s), ~${Math.round((RUNS * configs.length * (BENCH.durationMs + 4000)) / 60000)} min\n`);

async function totalCommands() {
  const s = await redis.sendCommand(['INFO', 'stats']);
  return Number(/total_commands_processed:(\d+)/.exec(s)[1]);
}

function startInstance(id, cfg) {
  return new Promise((resolve, reject) => {
    const child = fork(path.join(ROOT, 'src', 'server.js'), [], {
      env: { ...process.env, INSTANCE_ID: String(id), L1: cfg.l1 ? 'on' : 'off', PROTECT: cfg.protect },
      stdio: ['ignore', 'inherit', 'inherit', 'ipc'],
    });
    child.once('message', (m) => (m.ready ? resolve(child) : reject(new Error('bad ready'))));
    child.once('exit', (code) => reject(new Error(`instance ${id} exited with ${code}`)));
  });
}

async function runOne(cfg, rep) {
  const dir = path.join(sessionDir, cfg.id, `run${rep}`);
  fs.mkdirSync(dir, { recursive: true });

  // Only this study's own keys are removed, never the whole Redis.
  await redis.sendCommand(['DEL', BENCH.cacheKey, `lock:${BENCH.cacheKey}`]);
  await db.query('UPDATE products SET version = 1 WHERE id = 1');
  const v1 = JSON.stringify((await db.query('SELECT id, name, version FROM products WHERE id = 1')).rows[0]);

  const instances = await Promise.all(Array.from({ length: BENCH.instances }, (_, i) => startInstance(i, cfg)));
  const ports = instances.map((_, i) => BENCH.basePort + i);

  const t0 = Date.now() + 1000;
  await redis.sendCommand(['SET', BENCH.cacheKey, v1, 'PX', String(t0 + BENCH.expireAtMs - Date.now())]);
  const cmd0 = await totalCommands();

  // The mid-run update: DB first, then Redis with KEEPTTL so the expiry moment does not move.
  let updateAtRelMs = null;
  const updateTimer = setTimeout(async () => {
    await db.query('UPDATE products SET version = 2 WHERE id = 1');
    const v2 = JSON.stringify((await db.query('SELECT id, name, version FROM products WHERE id = 1')).rows[0]);
    await redis.sendCommand(['SET', BENCH.cacheKey, v2, 'KEEPTTL']);
    updateAtRelMs = Date.now() - t0;
  }, t0 + BENCH.updateAtMs - Date.now());

  const reqFile = path.join(dir, 'requests.ndjson.gz');
  const loadResult = await new Promise((resolve, reject) => {
    const child = fork(path.join(ROOT, 'src', 'load.js'), [], {
      env: {
        ...process.env,
        LOAD_ARGS: JSON.stringify({ t0, rate: BENCH.rate, durationMs: BENCH.durationMs, ports, outFile: reqFile, timeoutMs: BENCH.requestTimeoutMs }),
      },
      stdio: ['ignore', 'inherit', 'inherit', 'ipc'],
    });
    child.once('message', resolve);
    child.once('exit', (code) => code !== 0 && reject(new Error(`load exited with ${code}`)));
  });
  clearTimeout(updateTimer);
  const redisCommands = (await totalCommands()) - cmd0;

  // Use the existing IPC channels even when the load client has exhausted TCP ports.
  const stats = await Promise.all(instances.map((child) => new Promise((resolve, reject) => {
    child.once('exit', () => reject(new Error('instance exited before returning stats')));
    child.once('message', resolve);
    child.send('stats', (error) => { if (error) reject(error); });
  })));
  await Promise.all(instances.map((child) => new Promise((resolve) => {
    child.once('exit', resolve);
    child.disconnect();
  })));

  const ctx = { t0, bench: BENCH, updateAtRelMs, redisCommands, maxSendLagMs: Math.round(loadResult.maxSendLagMs) };
  fs.writeFileSync(path.join(dir, 'server-stats.json'), JSON.stringify({ t0, stats }, null, 1));
  const result = analyzeRun(readRequests(reqFile), stats, ctx);
  const run = { config: cfg, rep, t0, updateAtRelMs, redisCommands, maxSendLagMs: ctx.maxSendLagMs, result };
  fs.writeFileSync(path.join(dir, 'run.json'), JSON.stringify(run, null, 2));

  const r = result;
  console.log(
    `${cfg.id.padEnd(18)} run${rep}  db=${String(r.dbQueries).padStart(4)}  peakDb=${String(r.peakDbDemand).padStart(3)}  ` +
      `p95(after expiry)=${String(r.latencyAfterExpiry.p95).padStart(7)} ms  max=${String(r.latencyAfterExpiry.max).padStart(7)} ms  ` +
      `L1=${r.l1HitPct}%  stale=${r.staleResponses}  err=${r.errors}  lag=${ctx.maxSendLagMs}ms`,
  );
}

for (let rep = 1; rep <= RUNS; rep++) {
  const shift = (rep - 1) % configs.length;
  const order = [...configs.slice(shift), ...configs.slice(0, shift)];
  for (const cfg of order) await runOne(cfg, rep);
}

await redis.quit();
await db.end();
fs.writeFileSync(path.join(ROOT, 'results', 'LATEST'), session + '\n');
console.log('');
summarize(session);
