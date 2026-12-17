import { expect, test } from "vitest";
import { contactEmail, legalValue } from "./legal-config.mjs";

test("prefer the current Vercel contact and retain the legacy fallback", () => {
  const legacy = { NEXT_PUBLIC_CONTACT: "old@example.org" };
  expect(contactEmail({ ...legacy, NEXT_CONTACT: " new@example.org " })).toBe("new@example.org");
  expect(contactEmail(legacy)).toBe("old@example.org");
  expect(contactEmail({ ...legacy, NEXT_CONTACT: " " })).toBe("old@example.org");
});

test("do not publish an invalid contact or silently default to an outdated one", () => {
  expect(contactEmail({})).toBe("");
  expect(contactEmail({ NEXT_CONTACT: "invalid", NEXT_PUBLIC_CONTACT: "old@example.org" })).toBe("");
});

test("strip enclosing dotenv quotes from legal values", () => {
  expect(legalValue(' "private-hobby" ')).toBe("private-hobby");
  expect(legalValue("O'Neil")).toBe("O'Neil");
  expect(contactEmail({ NEXT_CONTACT: "'info@example.org'" })).toBe("info@example.org");
});
