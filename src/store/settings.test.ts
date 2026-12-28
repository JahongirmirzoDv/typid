import { describe, expect, it, vi } from "vitest";
import { DEFAULT_SETTINGS, SETTINGS_KEY, emulates, getSettings, sanitizeSettings, storedSettings, useSettings } from "./settings";

describe("sanitizeSettings", () => {
  it("returns the defaults for missing or broken input", () => {
    expect(sanitizeSettings(undefined)).toEqual(DEFAULT_SETTINGS);
    expect(sanitizeSettings("nonsense")).toEqual(DEFAULT_SETTINGS);
  });

  it("keeps known values of the right type", () => {
    const s = sanitizeSettings({ theme: "paper", fontSize: 2.25, blind: true });
    expect(s.theme).toBe("paper");
    expect(s.fontSize).toBe(2.25);
    expect(s.blind).toBe(true);
  });

  it("drops unknown keys", () => {
    const s = sanitizeSettings({ hacked: true }) as unknown as Record<string, unknown>;
    expect("hacked" in s).toBe(false);
  });

  it("replaces a value of the wrong type with the default", () => {
    const s = sanitizeSettings({ fontSize: "huge", liveWpm: "yes" });
    expect(s.fontSize).toBe(DEFAULT_SETTINGS.fontSize);
    expect(s.liveWpm).toBe(DEFAULT_SETTINGS.liveWpm);
  });

  it("fills in test options that an older backup did not have", () => {
    const s = sanitizeSettings({ test: { mode: "words", words: 50 } });
    expect(s.test.mode).toBe("words");
    expect(s.test.words).toBe(50);
    expect(s.test.seconds).toBe(DEFAULT_SETTINGS.test.seconds);
  });

  it("falls back to QWERTY for a layout this version does not have", () => {
    // Every page that draws a key would break on a layout that is not there.
    expect(sanitizeSettings({ layout: "bepo" }).layout).toBe("qwerty");
    expect(sanitizeSettings({ layout: "colemak" }).layout).toBe("colemak");
  });
});

describe("the UK layout, as it is written down", () => {
  const uk = { ...DEFAULT_SETTINGS, layout: "qwerty-uk" as const };

  /** How the version of December 2026 reads settings: known keys of the right type, and any text as a layout. */
  function asOlderVersion(input: Record<string, unknown>): Record<string, unknown> {
    const out: Record<string, unknown> = { ...DEFAULT_SETTINGS };
    for (const [key, fallback] of Object.entries(DEFAULT_SETTINGS))
      if (input[key] !== undefined && typeof input[key] === typeof fallback) out[key] = input[key];
    return out;
  }

  it("comes back as it was", () => {
    expect(sanitizeSettings(JSON.parse(JSON.stringify(storedSettings(uk))))).toEqual(uk);
    expect(sanitizeSettings(uk).layout).toBe("qwerty-uk");
  });

  it("is QWERTY to a version that knows only five layouts", () => {
    expect(asOlderVersion(storedSettings(uk)).layout).toBe("qwerty");
  });

  it("writes every other layout as before, with nothing added", () => {
    for (const layout of ["qwerty", "dvorak", "colemak", "colemak-dh", "workman"] as const) {
      const settings = { ...DEFAULT_SETTINGS, layout };
      expect(storedSettings(settings)).toEqual(settings);
    }
  });

  it("goes by the layout when an older version has changed it since", () => {
    // Such a version drops the mark, but one day somebody may edit the file by hand.
    expect(sanitizeSettings({ ...storedSettings(uk), layout: "dvorak" }).layout).toBe("dvorak");
  });

  it("is what the browser stores and what it reads back", async () => {
    const kept = new Map<string, string>();
    vi.stubGlobal("localStorage", {
      getItem: (k: string) => kept.get(k) ?? null,
      setItem: (k: string, v: string) => void kept.set(k, v),
      removeItem: (k: string) => void kept.delete(k),
    });
    useSettings.getState().set("layout", "qwerty-uk");
    const written = JSON.parse(String(kept.get(SETTINGS_KEY))) as { state: Record<string, unknown> };
    expect(written.state.layout).toBe("qwerty");
    useSettings.setState({ layout: "dvorak" });
    kept.set(SETTINGS_KEY, JSON.stringify(written));
    await useSettings.persist.rehydrate();
    expect(getSettings().layout).toBe("qwerty-uk");
    useSettings.getState().reset();
    vi.unstubAllGlobals();
  });
});

describe("emulates", () => {
  it("swaps the letters for every layout but the UK one, which the computer types by itself", () => {
    expect(emulates({ layout: "dvorak", emulateLayout: true })).toBe(true);
    expect(emulates({ layout: "dvorak", emulateLayout: false })).toBe(false);
    expect(emulates({ layout: "qwerty", emulateLayout: true })).toBe(true);
    expect(emulates({ layout: "qwerty-uk", emulateLayout: true })).toBe(false);
  });
});
