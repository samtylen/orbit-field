import { describe, expect, it } from "vitest";
import pkg from "../package.json";
import { VERSION } from "../src/index";

describe("package", () => {
  it("exports a version that matches package.json", () => {
    expect(VERSION).toBe(pkg.version);
  });

  it("has no runtime dependencies", () => {
    expect((pkg as Record<string, unknown>).dependencies).toBeUndefined();
  });
});
