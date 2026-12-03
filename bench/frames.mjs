// Real-time frame benchmark. Launches headless Chrome, runs the built package on a canvas for several scenarios and
// reports how long orbit-field's own work takes per frame (the animation-frame callback) and how steady the frame rate is.
// It does NOT measure the browser's painting or the GPU, and a laptop is not a phone: read the numbers with that in mind.
// Chrome's CPU slowdown pauses the page between tasks, so it does not stretch very short tasks. For that reason
// "work per frame" is reported only without slowdown; the slowdown scenarios report frame steadiness only.
// Needs Node 22+ (built-in WebSocket) and Chrome. Set CHROME_PATH if Chrome is not in the usual macOS place.
import { spawn } from "node:child_process";
import { createServer } from "node:http";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir, cpus, platform, release, totalmem } from "node:os";
import { join } from "node:path";

const root = new URL("..", import.meta.url).pathname;
const CHROME = process.env.CHROME_PATH ?? "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome";
const FRAMES = Number(process.env.BENCH_FRAMES ?? 600);
const WARMUP = 60;
const PORT = 9333;

const REPEATS = Number(process.env.BENCH_REPEATS ?? 3);
const scenarios = [
  { name: "340 dots (default), 1x display", dots: 340, dpr: 1, cpu: 1, interactive: false, measureWork: true },
  { name: "340 dots, cursor moving and clicking", dots: 340, dpr: 1, cpu: 1, interactive: true, measureWork: true },
  { name: "1000 dots, 1x display", dots: 1000, dpr: 1, cpu: 1, interactive: false, measureWork: true },
  { name: "340 dots, 2x display, 4x CPU slowdown", dots: 340, dpr: 2, cpu: 4, interactive: false, measureWork: false },
  { name: "340 dots, 2x display, 6x CPU slowdown, cursor and clicks", dots: 340, dpr: 2, cpu: 6, interactive: true, measureWork: false },
];

// ---- a tiny web server for the page and the built module
const page = `<!doctype html><html><body style="margin:0;background:#fff">
<div id="stage" style="position:relative;width:1200px;height:700px"><canvas id="c" style="position:absolute;inset:0;width:100%;height:100%"></canvas></div>
<script type="module">
import { createField } from "./index.js";
window.runBench = async (dots, frames, warmup, interactive, control) => {
  const durations = [], intervals = [];
  let last = null, count = 0;
  const raf = window.requestAnimationFrame.bind(window);
  window.requestAnimationFrame = (cb) => raf((t) => {
    const s = performance.now(); cb(t); const d = performance.now() - s;
    count++;
    if (count > warmup) { durations.push(d); if (last !== null) intervals.push(t - last); }
    last = t;
  });
  const stage = document.getElementById("stage");
  if (window.gc) window.gc();
  const heap0 = performance.memory ? performance.memory.usedJSHeapSize : 0;
  let loop = null;
  const field = control ? { destroy() {} } : createField(document.getElementById("c"), { seed: 1, density: { small: dots, large: dots } });
  if (control) { const tick = () => { if (durations.length < frames) window.requestAnimationFrame(tick); }; window.requestAnimationFrame(tick); }
  let timer = null, n = 0;
  if (interactive) timer = setInterval(() => {
    n++;
    const x = 600 + Math.cos(n / 20) * 400, y = 350 + Math.sin(n / 14) * 250;
    stage.dispatchEvent(new PointerEvent("pointermove", { clientX: x, clientY: y, bubbles: true, pointerType: "mouse" }));
    if (n % 30 === 0) stage.dispatchEvent(new PointerEvent("pointerdown", { clientX: x, clientY: y, bubbles: true, pointerType: "mouse" }));
  }, 16);
  await new Promise((resolve) => { const check = () => (durations.length >= frames ? resolve() : setTimeout(check, 100)); check(); });
  if (timer) clearInterval(timer);
  const heap1 = performance.memory ? performance.memory.usedJSHeapSize : 0;
  field.destroy();
  window.requestAnimationFrame = raf;
  return { durations, intervals, heapGrowth: heap1 - heap0 };
};
window.calibrate = () => { const t = performance.now(); let x = 0; for (let i = 0; i < 4e6; i++) x += Math.sin(i); return { ms: performance.now() - t, x }; };
window.ready = true;
</script></body></html>`;
const server = createServer((req, res) => {
  if (req.url?.startsWith("/index.js")) {
    res.writeHead(200, { "content-type": "application/javascript" });
    res.end(readFileSync(join(process.env.BENCH_DIST ?? join(root, "dist"), "index.js")));
  } else {
    res.writeHead(200, { "content-type": "text/html" });
    res.end(page);
  }
}).listen(0, "127.0.0.1");
await new Promise((r) => server.once("listening", r));
const siteUrl = `http://127.0.0.1:${server.address().port}/`;

// ---- launch Chrome and speak the DevTools protocol
const profile = mkdtempSync(join(tmpdir(), "orbit-bench-"));
const chrome = spawn(CHROME, [
  "--headless=new", `--remote-debugging-port=${PORT}`, `--user-data-dir=${profile}`, "--no-first-run", "--no-sandbox", "--disable-gpu", "--js-flags=--expose-gc --min-semi-space-size=96 --max-semi-space-size=96", "--enable-precise-memory-info",
  "--disable-background-timer-throttling", "--disable-renderer-backgrounding", "--disable-backgrounding-occluded-windows", "about:blank",
], { stdio: "ignore" });
const cleanup = () => { try { chrome.kill(); } catch {} server.close(); try { rmSync(profile, { recursive: true, force: true }); } catch {} };
process.on("exit", cleanup);

async function waitFor(fn, ms = 15000) {
  const end = Date.now() + ms;
  for (;;) { try { const v = await fn(); if (v) return v; } catch {} if (Date.now() > end) throw new Error("timed out waiting for Chrome"); await new Promise((r) => setTimeout(r, 150)); }
}
const target = await waitFor(async () => (await (await fetch(`http://127.0.0.1:${PORT}/json/list`)).json()).find((t) => t.type === "page"));
const ws = new WebSocket(target.webSocketDebuggerUrl);
await new Promise((res, rej) => { ws.onopen = res; ws.onerror = rej; });
let id = 0; const pending = new Map();
ws.onmessage = (m) => { const d = JSON.parse(m.data); if (d.id && pending.has(d.id)) { const { res, rej } = pending.get(d.id); pending.delete(d.id); d.error ? rej(new Error(JSON.stringify(d.error))) : res(d.result); } };
const send = (method, params = {}) => new Promise((res, rej) => { const i = ++id; pending.set(i, { res, rej }); ws.send(JSON.stringify({ id: i, method, params })); });
const evalIn = async (expression, awaitPromise = false) => {
  const r = await send("Runtime.evaluate", { expression, awaitPromise, returnByValue: true });
  if (r.exceptionDetails) throw new Error(JSON.stringify(r.exceptionDetails));
  return r.result.value;
};

const version = (await send("Browser.getVersion")).product;
const q = (a, p) => { const s = [...a].sort((x, y) => x - y); return s[Math.min(s.length - 1, Math.floor(s.length * p))]; };
const mean = (a) => a.reduce((x, y) => x + y, 0) / a.length;
const r2 = (n) => Math.round(n * 100) / 100;

async function once(sc, control = false) {
  await send("Emulation.setDeviceMetricsOverride", { width: 1200, height: 700, deviceScaleFactor: sc.dpr, mobile: false });
  await send("Emulation.setCPUThrottlingRate", { rate: sc.cpu });
  await send("Page.navigate", { url: siteUrl });
  await waitFor(() => evalIn("window.ready === true"));
  const calibrationMs = r2(await evalIn("window.calibrate().ms"));
  const out = await evalIn(`window.runBench(${sc.dots}, ${FRAMES}, ${WARMUP}, ${sc.interactive}, ${control})`, true);
  return { ...out, calibrationMs };
}
const median = (a) => q(a, 0.5);

// warm-up pass (not reported): lets Chrome compile and cache the code so the first scenario is not penalised
await once({ dots: 340, dpr: 1, cpu: 1, interactive: false });

// bytes allocated per frame: the same measurement wrapper with and without the animation, so only orbit-field's share remains
const heapSc = { dots: 340, dpr: 1, cpu: 1, interactive: false };
const withField = [], without = [];
for (let r = 0; r < REPEATS; r++) { withField.push((await once(heapSc)).heapGrowth); without.push((await once(heapSc, true)).heapGrowth); }
const bytesPerFrame = r2((median(withField) - median(without)) / FRAMES);
console.log(`allocation: ${bytesPerFrame} bytes per frame attributable to orbit-field (heap growth over ${FRAMES} frames: with ${median(withField)} B, control ${median(without)} B, ${REPEATS} repeats, medians)`);

if (process.env.BENCH_ALLOC_PROFILE) {
  // Which functions allocate? Uses V8's sampling heap profiler over one default scenario.
  await send("Emulation.setDeviceMetricsOverride", { width: 1200, height: 700, deviceScaleFactor: 1, mobile: false });
  await send("Page.navigate", { url: siteUrl });
  await waitFor(() => evalIn("window.ready === true"));
  await send("HeapProfiler.enable");
  await send("HeapProfiler.startSampling", { samplingInterval: 256, includeObjectsCollectedByMajorGC: true, includeObjectsCollectedByMinorGC: true });
  await evalIn(`window.runBench(340, ${FRAMES}, ${WARMUP}, false, ${process.env.BENCH_CONTROL === "1"})`, true);
  const { profile } = await send("HeapProfiler.stopSampling");
  const flat = new Map();
  (function walk(n) {
    const key = `${n.callFrame.functionName || "(anonymous)"}  ${n.callFrame.url.split("/").pop()}:${n.callFrame.lineNumber + 1}`;
    flat.set(key, (flat.get(key) ?? 0) + n.selfSize);
    n.children.forEach(walk);
  })(profile.head);
  const total = [...flat.values()].reduce((a, b) => a + b, 0);
  console.log(`sampled allocation total: ${Math.round(total / 1024)} KB over ${FRAMES} frames`);
  for (const [k, v] of [...flat].sort((a, b) => b[1] - a[1]).slice(0, 12)) console.log(String(Math.round(v / 1024)).padStart(7) + " KB  " + k);
  ws.close(); cleanup(); process.exit(0);
}

if (process.env.BENCH_ALLOC_ONLY) { ws.close(); cleanup(); process.exit(0); }

const results = [];
for (const sc of scenarios) {
  const runs = [];
  for (let r = 0; r < REPEATS; r++) {
    const { durations, intervals, calibrationMs } = await once(sc);
    const late = intervals.filter((i) => i > 25).length; // longer than 1.5 refresh intervals at 60 Hz
    runs.push({
      calibrationMs,
      workMean: mean(durations), workMedian: q(durations, 0.5), workP95: q(durations, 0.95), workP99: q(durations, 0.99), workMax: Math.max(...durations),
      fps: 1000 / mean(intervals), latePercent: (late / intervals.length) * 100,
    });
  }
  const med = (k) => r2(median(runs.map((x) => x[k])));
  const row = {
    scenario: sc.name,
    repeats: REPEATS,
    framesEach: FRAMES - 0,
    ...(sc.measureWork ? { workMs: { mean: med("workMean"), median: med("workMedian"), p95: med("workP95"), p99: med("workP99"), worstMaxAcrossRepeats: r2(Math.max(...runs.map((x) => x.workMax))) } } : {}),
    fps: med("fps"),
    lateFramesPercent: r2(Math.max(...runs.map((x) => x.latePercent))),
    calibrationMsPerRepeat: runs.map((x) => x.calibrationMs),
  };
  results.push(row);
  console.log(`${sc.name}`);
  if (row.workMs) console.log(`  work per frame (median of ${REPEATS} runs): mean ${row.workMs.mean} ms, median ${row.workMs.median}, p95 ${row.workMs.p95}, p99 ${row.workMs.p99}, worst single frame ${row.workMs.worstMaxAcrossRepeats}`);
  console.log(`  frame rate: ${row.fps} fps; late frames (over 25 ms apart), worst repeat: ${row.lateFramesPercent}%`);
  console.log(`  machine speed check per repeat (fixed 4M-sin loop, ms): ${row.calibrationMsPerRepeat.join(", ")}`);
}
await send("Emulation.setCPUThrottlingRate", { rate: 1 });

const info = { allocationBytesPerFrame: bytesPerFrame, repeats: REPEATS, date: new Date().toISOString().slice(0, 10), browser: version, machine: `${cpus()[0]?.model ?? "unknown CPU"}, ${Math.round(totalmem() / 2 ** 30)} GB RAM, ${platform()} ${release()}`, framesPerScenario: FRAMES, warmupFramesDiscarded: WARMUP, note: "headless Chrome, software rendering (--disable-gpu). Work per frame = time inside the animation-frame callback (orbit-field's own JavaScript and canvas commands); it excludes the browser's painting. Chrome's CPU slowdown pauses the page between tasks and does not stretch very short tasks, so slowdown scenarios report frame steadiness only. A laptop is not a phone." };
console.log("\n" + JSON.stringify(info, null, 2));
if (process.argv.includes("--save")) writeFileSync(join(root, "bench", "results.json"), JSON.stringify({ info, results }, null, 2) + "\n");
ws.close();
cleanup();
process.exit(0);
