import { describe, expect, it } from "vitest";
import { cleanName } from "./users";

describe("cleanName", () => {
  it("saca espacios de más", () => expect(cleanName("  Ana   María ")).toEqual({ name: "Ana María" }));
  it("rechaza nombres muy cortos o muy largos", () => {
    expect(cleanName(" A ")).toHaveProperty("error");
    expect(cleanName("x".repeat(41))).toHaveProperty("error");
  });
});
