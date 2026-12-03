import { defineConfig } from "tsup";

export default defineConfig({
  entry: { index: "src/index.ts", react: "src/react.ts" },
  format: ["esm", "cjs"],
  dts: true,
  clean: true,
  treeshake: true,
  minify: false, // published unminified; size is measured on the minified+gzipped output by the size check
  external: ["react", "react/jsx-runtime"],
});
