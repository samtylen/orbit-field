import { readFileSync, writeFileSync } from "node:fs";
import { defineConfig } from "tsup";

const shared = {
  format: ["esm", "cjs"] as ("esm" | "cjs")[],
  dts: true,
  treeshake: true,
  minify: false, // published unminified; size is measured on the minified+gzipped output
};

export default defineConfig([
  {
    ...shared,
    entry: { index: "src/index.ts" },
    clean: true,
  },
  {
    ...shared,
    entry: { react: "src/react.ts" },
    external: ["react", "react/jsx-runtime", "orbit-field"],
    // The React entry uses hooks, so Next.js and other server-component frameworks need to know it is client code.
    // (tsup's own banner option is dropped by the bundler, so the marker is added after the build.)
    onSuccess: async () => {
      for (const file of ["dist/react.js", "dist/react.cjs"]) {
        const code = readFileSync(file, "utf8");
        if (!code.startsWith('"use client"')) writeFileSync(file, `"use client";\n${code}`);
      }
    },
  },
]);
