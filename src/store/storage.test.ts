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

// Settings and progress each have their own safeStorage; what they share is whether this
// browser is keeping anything at all. Every test here starts from a freshly loaded module.
describe("knowing that nothing is being kept", () => {
  const working = () => {
    const data = new Map<string, string>();
    return {
      getItem: (k: string) => data.get(k) ?? null,
      setItem: (k: string, v: string) => void data.set(k, v),
      removeItem: (k: string) => void data.delete(k),
    };
  };

  async function load() {
    vi.resetModules();
    return import("./storage");
  }

  it("says nothing while localStorage takes the writes", async () => {
    vi.stubGlobal("localStorage", working());
    const m = await load();
    const heard = vi.fn();
    m.onStorageFallback(heard);
    m.safeStorage().setItem("a", "1");
    expect(m.storageFellBack()).toBe(false);
    expect(heard).not.toHaveBeenCalled();
  });

  it("notices the first write that only reached memory, and tells listeners once", async () => {
    vi.stubGlobal("localStorage", undefined);
    const m = await load();
    const heard = vi.fn();
    m.onStorageFallback(heard);
    expect(m.storageFellBack()).toBe(false);

    const settings = m.safeStorage();
    const progress = m.safeStorage();
    settings.setItem("a", "1");
    settings.setItem("a", "2");
    progress.setItem("b", "3");

    expect(m.storageFellBack()).toBe(true);
    expect(heard).toHaveBeenCalledTimes(1);
  });

  // Chrome with site data blocked: touching localStorage at all throws a SecurityError.
  it("notices it when the browser blocks site data", async () => {
    vi.stubGlobal("localStorage", undefined);
    Object.defineProperty(globalThis, "localStorage", {
      configurable: true,
      get() {
        throw new DOMException("Access is denied for this document.", "SecurityError");
      },
    });
    const m = await load();
    const s = m.safeStorage();
    expect(s.getItem("a")).toBeNull();
    expect(m.storageFellBack()).toBe(false);
    s.setItem("a", "1");
    expect(s.getItem("a")).toBe("1");
    expect(m.storageFellBack()).toBe(true);
  });

  it("does not tell a listener that has stopped listening", async () => {
    vi.stubGlobal("localStorage", undefined);
    const m = await load();
    const heard = vi.fn();
    const stop = m.onStorageFallback(heard);
    stop();
    m.safeStorage().setItem("a", "1");
    expect(heard).not.toHaveBeenCalled();
    expect(m.storageFellBack()).toBe(true);
  });

  it("still never throws when a listener does", async () => {
    vi.stubGlobal("localStorage", undefined);
    const m = await load();
    m.onStorageFallback(() => {
      throw new Error("listener broke");
    });
    const s = m.safeStorage();
    expect(() => s.setItem("a", "1")).not.toThrow();
    expect(s.getItem("a")).toBe("1");
  });
});
