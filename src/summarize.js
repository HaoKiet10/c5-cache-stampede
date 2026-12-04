// npm run summarize [-- <session>]
// Recomputes every number from the raw files of a session (default: results/LATEST)
// and prints median [min–max] per configuration. Writes results/<session>/summary.md
// and summary.json.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { analyzeRun, readRequests, median } from './analyze.js';
import { CONFIGS } from './config.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

function spread(xs) {
  const v = xs.filter((x) => x != null);
  if (!v.length) return { median: null, min: null, max: null };
  return { median: median(v), min: Math.min(...v), max: Math.max(...v) };
}
const fmt = (s, digits = 0) => {
  if (s.median == null) return '–';
  const f = (x) => (digits ? x.toFixed(digits) : String(Math.round(x)));
  return s.min === s.max ? f(s.median) : `${f(s.median)} [${f(s.min)}–${f(s.max)}]`;
};

const METRICS = [
  ['DB queries', (r) => r.dbQueries, 0],
  ['peak DB demand', (r) => r.peakDbDemand, 0],
  ['slow requests (>100 ms)', (r) => r.slowRequests, 0],
  ['L1 hit %', (r) => r.l1HitPct, 1],
  ['L2 hit %', (r) => r.l2HitPct, 1],
  ['p50 ms (after expiry)', (r) => r.latencyAfterExpiry.p50, 1],
  ['p95 ms (after expiry)', (r) => r.latencyAfterExpiry.p95, 1],
  ['p99 ms (after expiry)', (r) => r.latencyAfterExpiry.p99, 1],
  ['max ms (after expiry)', (r) => r.latencyAfterExpiry.max, 0],
  ['p50 ms (whole run)', (r) => r.latencyAll.p50, 2],
  ['Redis commands', (r) => r.redisCommands, 0],
  ['stale responses', (r) => r.staleResponses, 0],
  ['stale window ms', (r) => r.staleWindowMs, 0],
  ['errors', (r) => r.errors, 0],
  ['lock timeouts', (r) => r.lockTimeouts, 0],
  ['max send lag ms', (r) => r.maxSendLagMs, 0],
];

export function summarize(session) {
  const dir = path.join(ROOT, 'results', session);
  const meta = JSON.parse(fs.readFileSync(path.join(dir, 'meta.json'), 'utf8'));
  const byConfig = {};
  for (const cfg of CONFIGS) {
    const cdir = path.join(dir, cfg.id);
    if (!fs.existsSync(cdir)) continue;
    const runs = [];
    for (const rd of fs.readdirSync(cdir).sort()) {
      const run = JSON.parse(fs.readFileSync(path.join(cdir, rd, 'run.json'), 'utf8'));
      const { stats } = JSON.parse(fs.readFileSync(path.join(cdir, rd, 'server-stats.json'), 'utf8'));
      // Recompute from raw logs rather than trusting run.json's stored result.
      const result = analyzeRun(readRequests(path.join(cdir, rd, 'requests.ndjson.gz')), stats, {
        t0: run.t0, bench: meta.bench, updateAtRelMs: run.updateAtRelMs, redisCommands: run.redisCommands, maxSendLagMs: run.maxSendLagMs,
      });
      runs.push({ run: rd, ...result });
    }
    byConfig[cfg.id] = { config: cfg, n: runs.length, runs };
  }

  const ids = Object.keys(byConfig);
  const table = {};
  for (const [name, get, digits] of METRICS) {
    table[name] = {};
    for (const id of ids) table[name][id] = { ...spread(byConfig[id].runs.map(get)), digits };
  }

  const b = meta.bench;
  let md = `# Summary — session ${session}\n\n`;
  md += `${meta.machine.cpu}, ${meta.machine.logicalCpus} logical CPUs, ${meta.machine.memGB} GB · ${meta.machine.platform}\n`;
  md += `Node ${meta.versions.node} · Redis ${meta.versions.redis} · PostgreSQL ${meta.versions.postgres} · npm redis ${meta.versions.npmRedis} · npm pg ${meta.versions.npmPg}\n\n`;
  md += `${b.instances} instances · ${b.rate} req/s for ${b.durationMs / 1000} s · update at ${b.updateAtMs / 1000} s · L2 key expires at ${b.expireAtMs / 1000} s · ` +
    `L1 TTL ${b.l1TtlMs / 1000} s · DB query ${b.dbDelayMs} ms · pool ${b.dbPoolSize}/instance\n\n`;
  md += `Each cell: median [min–max] over ${Math.min(...ids.map((i) => byConfig[i].n))}+ runs. "after expiry" = requests sent from ${b.expireAtMs / 1000} s to the end.\n\n`;
  md += `| metric | ${ids.join(' | ')} |\n|---|${ids.map(() => '---:').join('|')}|\n`;
  for (const [name] of METRICS) md += `| ${name} | ${ids.map((id) => fmt(table[name][id], table[name][id].digits)).join(' | ')} |\n`;

  fs.writeFileSync(path.join(dir, 'summary.md'), md);
  fs.writeFileSync(path.join(dir, 'summary.json'), JSON.stringify({ meta, table, perRun: byConfig }, null, 2));
  console.log(md);
  console.log(`written: results/${session}/summary.md`);
  return table;
}

if (process.argv[1] && fileURLToPath(import.meta.url) === path.resolve(process.argv[1])) {
  const session = process.argv[2] ?? fs.readFileSync(path.join(ROOT, 'results', 'LATEST'), 'utf8').trim();
  summarize(session);
}
