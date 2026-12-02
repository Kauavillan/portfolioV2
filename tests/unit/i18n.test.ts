import { describe, expect, it } from "vitest";
// The same checks `pnpm run check:i18n` prints for the owner.
import { runChecks } from "../../scripts/check-i18n.mjs";

describe("content and i18n", () => {
  it("keeps en and pt in parity and every data entry covered by its translations", async () => {
    const { errors, counts } = await runChecks();
    expect(errors).toEqual([]);
    expect(counts.en).toBe(counts.pt);
    expect(counts.projects).toBeGreaterThan(0);
  });
});
