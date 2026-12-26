import { describe, expect, it } from "vitest";
import { DEFAULT_SETTINGS, sanitizeSettings } from "./settings";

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
});
