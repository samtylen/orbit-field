// Loads the BUILT package through its public entry points (ESM and CommonJS) and checks the basics.
// Runs on old Node versions in CI without installing any development tools.
import { createRequire } from "node:module";
import { readFileSync } from "node:fs";

const pkg = JSON.parse(readFileSync(new URL("../package.json", import.meta.url), "utf8"));
const esm = await import("orbit-field");
const cjs = createRequire(import.meta.url)("orbit-field");

const problems = [];
if (esm.VERSION !== pkg.version) problems.push(`ESM VERSION ${esm.VERSION} != ${pkg.version}`);
if (cjs.VERSION !== pkg.version) problems.push(`CJS VERSION ${cjs.VERSION} != ${pkg.version}`);
if (pkg.dependencies) problems.push("package has runtime dependencies");

if (problems.length) {
  console.error("Smoke test FAILED:\n- " + problems.join("\n- "));
  process.exit(1);
}
console.log(`Smoke test passed on Node ${process.versions.node}: ESM and CommonJS entry points load, version ${pkg.version}.`);
