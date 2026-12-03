// Measures the built package the way a user's bundler would see it: minified, then gzip (level 9) and brotli (quality 11).
// Run after `npm run build`. Exits with an error if a budget is exceeded.
import { build } from "esbuild";
import { brotliCompressSync, gzipSync, constants } from "node:zlib";
import { mkdtempSync, writeFileSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";

const root = resolve(new URL("..", import.meta.url).pathname);
const dist = (f) => join(root, "dist", f);
const tmp = mkdtempSync(join(tmpdir(), "orbit-size-"));

async function measure(label, entry, { external = [], alias = {} } = {}) {
  const out = join(tmp, label.replace(/\W+/g, "_") + ".js");
  await build({ entryPoints: [entry], bundle: true, minify: true, format: "esm", outfile: out, external, alias, logLevel: "silent", treeShaking: true });
  const code = readFileSync(out);
  return {
    label,
    minified: code.length,
    gzip: gzipSync(code, { level: 9 }).length,
    brotli: brotliCompressSync(code, { params: { [constants.BROTLI_PARAM_QUALITY]: 11 } }).length,
  };
}

const onlyCreateField = join(tmp, "only-createField.js");
writeFileSync(onlyCreateField, `import { createField } from ${JSON.stringify(dist("index.js"))};\nconsole.log(createField);\n`);
const onlyOptions = join(tmp, "only-resolveOptions.js");
writeFileSync(onlyOptions, `import { resolveOptions } from ${JSON.stringify(dist("index.js"))};\nconsole.log(resolveOptions);\n`);

// A budget is a promise about gzipped bytes. Change these on purpose, never by accident.
const BUDGET = { "core (everything exported)": 3584, "core (createField only)": 3584, "React wrapper alone": 1024, "React + core (without React)": 4608 };

const rows = [
  await measure("core (everything exported)", dist("index.js")),
  await measure("core (createField only)", onlyCreateField),
  await measure("core (resolveOptions only)", onlyOptions),
  await measure("React wrapper alone", dist("react.js"), { external: ["react", "react/jsx-runtime", "orbit-field"] }),
  await measure("React + core (without React)", dist("react.js"), { external: ["react", "react/jsx-runtime"], alias: { "orbit-field": dist("index.js") } }),
];

const pad = (s, n) => String(s).padEnd(n);
console.log(pad("", 34) + pad("minified", 12) + pad("gzip", 10) + pad("brotli", 10) + "budget (gzip)");
let failed = false;
for (const r of rows) {
  const b = BUDGET[r.label];
  const over = b !== undefined && r.gzip > b;
  if (over) failed = true;
  console.log(pad(r.label, 34) + pad(r.minified + " B", 12) + pad(r.gzip + " B", 10) + pad(r.brotli + " B", 10) + (b === undefined ? "-" : `${b} B ${over ? "EXCEEDED" : "ok"}`));
}
if (process.argv.includes("--json")) console.log(JSON.stringify(rows));
if (failed) {
  console.error("\nSize budget exceeded.");
  process.exit(1);
}
