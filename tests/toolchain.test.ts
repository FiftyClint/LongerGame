import { describe, expect, it } from "vitest";

// Infrastructure check only. This asserts the test runner executes and that the
// "@/*" path alias resolves the same way it does in the Next.js build, so that a
// green `npm test` is a real signal and not an empty run.
describe("toolchain", () => {
  it("runs typescript tests", () => {
    const cm: number = 2.54;
    expect(cm).toBeCloseTo(2.54, 2);
  });

  it("resolves the @/ path alias", async () => {
    const pkg = await import("@/package.json");
    expect(pkg.default.name).toBe("thelongergame");
  });
});
