import { describe, expect, it } from "vitest";
import * as math from "./math";

describe("consistencyFromVariation", () => {
  it("scores speed that never varies as 100", () => {
    expect(math.consistencyFromVariation(0)).toBe(100);
  });

  it("scores speed that varies by a fifth of its average as about 80", () => {
    // 0.2 + 0.2^3 / 3 + 0.2^5 / 5 = 0.2 + 0.0026667 + 0.000064 = 0.2027307
    // tanh(0.2027307) = 0.1999982, so 100 × (1 - 0.1999982) = 80.0002
    expect(math.consistencyFromVariation(0.2)).toBeCloseTo(80.0002, 3);
  });

  it("has one name: the old one, kogasa, is gone", () => {
    expect(Object.keys(math)).not.toContain("kogasa");
  });
});
