// Turns the raw output of one run (per-request log + per-instance DB log) into
// the numbers reported in REPORT.md. summarize.js and measure.js both use it,
// so every reported number can be recomputed from results/ alone.
import fs from 'node:fs';
import zlib from 'node:zlib';

export function percentile(sorted, p) {
  if (sorted.length === 0) return null;
  const idx = Math.min(sorted.length - 1, Math.ceil((p / 100) * sorted.length) - 1);
  return sorted[Math.max(0, idx)];
}

export function median(xs) {
  const s = xs.filter((x) => x != null).sort((a, b) => a - b);
  if (s.length === 0) return null;
  const m = Math.floor(s.length / 2);
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
}

// Highest number of intervals open at the same moment.
function peakOverlap(intervals) {
  const ev = [];
  for (const [a, b] of intervals) { ev.push([a, 1]); ev.push([b, -1]); }
  ev.sort((x, y) => x[0] - y[0] || x[1] - y[1]); // ends before starts at the same ms
  let cur = 0, peak = 0;
  for (const [, d] of ev) { cur += d; if (cur > peak) peak = cur; }
  return peak;
}

function latencyStats(lats) {
  const s = [...lats].sort((a, b) => a - b);
  const r = (x) => (x == null ? null : Math.round(x * 10) / 10);
  return { n: s.length, p50: r(percentile(s, 50)), p95: r(percentile(s, 95)), p99: r(percentile(s, 99)), max: r(s[s.length - 1]) };
}

export function readRequests(file) {
  const text = zlib.gunzipSync(fs.readFileSync(file)).toString('utf8');
  return text.split('\n').filter(Boolean).map((l) => JSON.parse(l));
}

// reqs: per-request records; stats: /stats of every instance; ctx: { t0, bench, ... }
export function analyzeRun(reqs, stats, ctx) {
  const { bench, t0 } = ctx;
  const ok = reqs.filter((r) => !r.err);
  const src = { l1: 0, l2: 0, db: 0, sf: 0, lockwait: 0 };
  for (const r of ok) src[r.src] = (src[r.src] ?? 0) + 1;

  const reachedL2 = ok.length - src.l1;
  const db = stats.flatMap((s) => s.dbLog.map((d) => ({ req: d.req - t0, acq: d.acq - t0, end: d.end - t0 })));
  db.sort((a, b) => a.req - b.req);

  const post = ok.filter((r) => r.t >= bench.expireAtMs);
  const stale = ok.filter((r) => r.t >= ctx.updateAtRelMs && r.v === 1);

  return {
    requests: reqs.length,
    errors: reqs.length - ok.length,
    lockTimeouts: stats.reduce((a, s) => a + (s.counts.lockTimeout ?? 0), 0),
    src,
    l1HitPct: ok.length ? +((100 * src.l1) / ok.length).toFixed(2) : null,
    l2HitPct: reachedL2 ? +((100 * src.l2) / reachedL2).toFixed(2) : null,
    dbQueries: db.length,
    dbQueriesPerInstance: stats.map((s) => s.dbLog.length),
    peakDbRunning: peakOverlap(db.map((d) => [d.acq, d.end])),
    peakDbDemand: peakOverlap(db.map((d) => [d.req, d.end])), // running + waiting for a pool connection
    firstDbAtMs: db.length ? Math.round(db[0].req) : null,
    lastDbEndMs: db.length ? Math.round(Math.max(...db.map((d) => d.end))) : null,
    latencyAll: latencyStats(ok.map((r) => r.lat)),
    latencyAfterExpiry: latencyStats(post.map((r) => r.lat)),
    slowRequests: ok.filter((r) => r.lat > 100).length, // stampede victims; p95 is too coarse to see them
    staleResponses: stale.length,
    staleWindowMs: stale.length ? Math.round(Math.max(...stale.map((r) => r.t)) - ctx.updateAtRelMs) : 0,
    redisCommands: ctx.redisCommands,
    maxSendLagMs: ctx.maxSendLagMs,
  };
}
