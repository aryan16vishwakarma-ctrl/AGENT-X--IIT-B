import { describe, it, expect } from "vitest";
import { canonical, shorten } from "./api";
describe("portable credential representation", () => {
  it("orders nested keys without changing Unicode or array order", () => {
    expect(canonical({ z: ["नागपुर", 2], a: { b: 2, a: 1 } })).toBe(
      '{"a":{"a":1,"b":2},"z":["नागपुर",2]}',
    );
  });
  it("shortens public identifiers only for display", () => {
    expect(shorten("short")).toBe("short");
    expect(shorten("a".repeat(48))).toBe("a".repeat(12) + "…" + "a".repeat(6));
  });
});
