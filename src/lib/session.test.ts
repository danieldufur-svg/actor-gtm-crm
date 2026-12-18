import { expect, it } from "vitest";
import { landingPageEnabled, safeEqual, safeNext, sessionToken } from "./session";

it("switches the Actor-branded landing page off when the CRM has no password", () => {
  expect(landingPageEnabled({ APP_PASSWORD: "x" })).toBe(true);
  expect(landingPageEnabled({ APP_PASSWORD: "  " })).toBe(false);
  expect(landingPageEnabled({})).toBe(false);
});

it("hashes the password into a stable token that isn't the password", async () => {
  const t = await sessionToken("hunter2");
  expect(t).toMatch(/^[0-9a-f]{64}$/);
  expect(t).toBe(await sessionToken("hunter2"));
  expect(t).not.toBe(await sessionToken("hunter3"));
  expect(t.includes("hunter2")).toBe(false);
});

it("compares tokens and keeps the after-sign-in redirect on this site", () => {
  expect(safeEqual("abc", "abc")).toBe(true);
  expect(safeEqual("abc", "abd")).toBe(false);
  expect(safeEqual("abc", "ab")).toBe(false);
  expect(safeNext("/import")).toBe("/import");
  expect(safeNext("//evil.example")).toBe("/");
  expect(safeNext("https://evil.example")).toBe("/");
  expect(safeNext(undefined)).toBe("/");
});
