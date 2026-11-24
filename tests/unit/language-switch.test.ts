import { describe, expect, it } from "vitest";
import {
  NAVIGATE_AFTER_MS,
  SLIDE_MS,
  STASH_MAX_AGE_MS,
  localeIndex,
  parseStash,
  resolveSelected,
  serializeStash,
} from "@lib/language-switch";

describe("resolveSelected", () => {
  it("shows the real locale when nothing is pending", () => {
    expect(resolveSelected("en", null)).toBe("en");
  });
  it("shows the pressed locale while the switch is in flight", () => {
    expect(resolveSelected("en", { from: "en", to: "pt" })).toBe("pt");
  });
  it("shows the way back when pressed again before the navigation fired", () => {
    expect(resolveSelected("en", { from: "en", to: "en" })).toBe("en");
  });
  it("drops a pending choice made from another locale (the route changed under it)", () => {
    expect(resolveSelected("pt", { from: "en", to: "pt" })).toBe("pt");
    expect(resolveSelected("pt", { from: "en", to: "en" })).toBe("pt");
  });
});

describe("localeIndex", () => {
  it("is the slot of the locale, in routing order", () => {
    expect(localeIndex(["en", "pt"], "en")).toBe(0);
    expect(localeIndex(["en", "pt"], "pt")).toBe(1);
  });
  it("never leaves the track for an unknown locale", () => {
    expect(localeIndex(["en", "pt"], "fr")).toBe(0);
  });
});

describe("timing", () => {
  it("navigates before the slide ends, but late enough for the thumb to be at rest", () => {
    expect(NAVIGATE_AFTER_MS).toBeLessThan(SLIDE_MS);
    expect(NAVIGATE_AFTER_MS / SLIDE_MS).toBeGreaterThan(0.7);
  });
});

describe("stash", () => {
  const now = 1_000_000;
  const fresh = (extra: object = {}) =>
    serializeStash({ hash: "#work", focus: true, at: now - 500, ...extra });

  it("round-trips the hash and the focus flag", () => {
    expect(parseStash(fresh(), now)).toEqual({ hash: "#work", focus: true });
    expect(parseStash(fresh({ hash: "", focus: false }), now)).toEqual({ hash: "", focus: false });
  });
  it("means nothing to restore when empty, garbage or the wrong shape", () => {
    const none = { hash: "", focus: false };
    expect(parseStash(null, now)).toEqual(none);
    expect(parseStash("", now)).toEqual(none);
    expect(parseStash("{not json", now)).toEqual(none);
    expect(parseStash("42", now)).toEqual(none);
    expect(parseStash("null", now)).toEqual(none);
    expect(parseStash(JSON.stringify({ hash: "#work", focus: true }), now)).toEqual(none); // no timestamp
  });
  it("ignores a switch that never completed (expired) or is from the future", () => {
    const none = { hash: "", focus: false };
    expect(parseStash(fresh({ at: now - STASH_MAX_AGE_MS - 1 }), now)).toEqual(none);
    expect(parseStash(fresh({ at: now + 1 }), now)).toEqual(none);
    expect(parseStash(fresh({ at: now - STASH_MAX_AGE_MS }), now).hash).toBe("#work");
  });
  it("only restores something that is a hash, and only an explicit focus request", () => {
    expect(parseStash(fresh({ hash: "javascript:alert(1)" }), now).hash).toBe("");
    expect(parseStash(fresh({ hash: 7 }), now).hash).toBe("");
    expect(parseStash(fresh({ focus: "yes" }), now).focus).toBe(false);
  });
});
