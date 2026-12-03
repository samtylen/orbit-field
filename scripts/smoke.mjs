// Loads the BUILT package through its public entry points and checks the basics.
// The core check runs on old Node versions in CI without installing any development tools.
// The React check runs only where React is installed.
import { createRequire } from "node:module";
import { readFileSync } from "node:fs";

const pkg = JSON.parse(readFileSync(new URL("../package.json", import.meta.url), "utf8"));
const problems = [];
const notes = [];

// ---- core, as ES module and as CommonJS
const esm = await import("orbit-field");
const cjs = createRequire(import.meta.url)("orbit-field");
if (esm.VERSION !== pkg.version) problems.push(`ESM VERSION ${esm.VERSION} != ${pkg.version}`);
if (cjs.VERSION !== pkg.version) problems.push(`CJS VERSION ${cjs.VERSION} != ${pkg.version}`);
for (const name of ["createField", "resolveOptions", "step", "palettes"]) {
  if (!(name in esm)) problems.push(`core export missing: ${name}`);
}
if (pkg.dependencies) problems.push("package has runtime dependencies");

// ---- React entry (only where React is installed)
let hasReact = true;
try {
  await import("react");
} catch {
  hasReact = false;
}
if (hasReact) {
  const react = await import("orbit-field/react");
  if (typeof react.OrbitField !== "function") problems.push("React entry: OrbitField is missing");
  if (typeof react.useOrbitField !== "function") problems.push("React entry: useOrbitField is missing");
  for (const file of ["../dist/react.js", "../dist/react.cjs"]) {
    const head = readFileSync(new URL(file, import.meta.url), "utf8").slice(0, 20);
    if (!head.startsWith('"use client"')) problems.push(`${file} does not start with "use client"`);
  }
  const core = readFileSync(new URL("../dist/react.js", import.meta.url), "utf8");
  if (/function resolveOptions|function createParticles/.test(core)) problems.push("React entry contains its own copy of the core");
  notes.push("React entry loads, is marked client-only, shares the core");
} else {
  notes.push("React not installed here, React entry skipped");
}

if (problems.length) {
  console.error("Smoke test FAILED:\n- " + problems.join("\n- "));
  process.exit(1);
}
console.log(`Smoke test passed on Node ${process.versions.node}: core ESM and CommonJS load, version ${pkg.version}. ${notes.join("; ")}.`);
