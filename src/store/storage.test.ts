import { afterEach, describe, expect, it, vi } from "vitest";
import { safeStorage } from "./storage";

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("safeStorage", () => {
  it("works in memory when the browser has no localStorage", () => {
    vi.stubGlobal("localStorage", undefined);
    const s = safeStorage();
    s.setItem("a", "1");
    expect(s.getItem("a")).toBe("1");
    s.removeItem("a");
    expect(s.getItem("a")).toBeNull();
  });

  it("uses localStorage when it is available", () => {
    const data = new Map<string, string>();
    vi.stubGlobal("localStorage", {
      getItem: (k: string) => data.get(k) ?? null,
      setItem: (k: string, v: string) => void data.set(k, v),
      removeItem: (k: string) => void data.delete(k),
    });
    safeStorage().setItem("a", "1");
    expect(data.get("a")).toBe("1");
  });

  it("keeps working in memory when localStorage refuses to write", () => {
    vi.stubGlobal("localStorage", {
      getItem: () => null,
      setItem: () => {
        throw new Error("QuotaExceededError");
      },
      removeItem: () => {},
    });
    const s = safeStorage();
    expect(() => s.setItem("a", "1")).not.toThrow();
    expect(s.getItem("a")).toBe("1");
  });
});
