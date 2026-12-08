// Open-loop load generator: sends requests on a fixed schedule (BENCH.rate per
// second), whether or not earlier requests have answered, so a slow server
// cannot slow the load down and hide its own latency (no coordinated omission).
// Requests go round-robin to the instances. Every request is written to a
// gzipped NDJSON file:
//   { t: ms since T0 when sent, lat: ms, i: instance, src, v: version, err? }
import http from 'node:http';
import fs from 'node:fs';
import zlib from 'node:zlib';
import { performance } from 'node:perf_hooks';

const { t0, rate, durationMs, ports, outFile, timeoutMs } = JSON.parse(process.env.LOAD_ARGS);

// Per instance. Queue excess requests in the agent, with queue time included in latency.
const agent = new http.Agent({ keepAlive: true, maxSockets: 128 });
const out = zlib.createGzip();
const file = fs.createWriteStream(outFile);
out.pipe(file);

const total = Math.round((rate * durationMs) / 1000);
const gapMs = 1000 / rate;
let sent = 0;
let done = 0;
let maxLag = 0;

function fire(n) {
  const inst = n % ports.length;
  const t = n * gapMs; // scheduled send time, relative to T0
  const start = performance.now();
  const lag = Date.now() - t0 - t; // how late the generator itself sent this request
  if (lag > maxLag) maxLag = lag;
  const req = http.get(
    { host: '127.0.0.1', port: ports[inst], path: '/item', agent, timeout: timeoutMs },
    (res) => {
      let body = '';
      res.setEncoding('utf8');
      res.on('data', (c) => (body += c));
      res.on('end', () => {
        const lat = performance.now() - start;
        let rec;
        if (res.statusCode === 200) {
          const b = JSON.parse(body);
          rec = { t: +t.toFixed(2), lat: +lat.toFixed(2), i: inst, src: b.src, v: b.v };
        } else {
          rec = { t: +t.toFixed(2), lat: +lat.toFixed(2), i: inst, err: `http ${res.statusCode}` };
        }
        finish(rec);
      });
    },
  );
  req.on('timeout', () => req.destroy(new Error('timeout')));
  req.on('error', (e) => {
    finish({ t: +t.toFixed(2), lat: +(performance.now() - start).toFixed(2), i: inst, err: e.message });
  });
}

function finish(rec) {
  out.write(JSON.stringify(rec) + '\n');
  done++;
  if (done === total) {
    file.once('close', () => {
      agent.destroy();
      process.send?.({ done: true, total, maxSendLagMs: maxLag });
    });
    out.end();
  }
}

// Wait for T0, then keep the schedule: on each tick send every request whose
// time has come.
function tick() {
  const elapsed = Date.now() - t0;
  while (sent < total && sent * gapMs <= elapsed) fire(sent++);
  if (sent < total) setTimeout(tick, 1);
}
setTimeout(tick, Math.max(0, t0 - Date.now()));
