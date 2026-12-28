import { describe, expect, it } from "vitest";
import { getLayout } from "@/content/layouts";
import { NO_DATA } from "@/features/practice/usePracticeData";
import type { PracticeContext } from "@/features/practice/types";
import { buildDrill, quoteCredit } from "./drill";
import { chooseDrills, type Drill } from "./fast";

const drill = (mode: string, over: Partial<Drill> = {}): Drill => ({ mode, options: {}, minutes: 3, words: 180, why: "It helps.", ...over });
const quote = { id: "q", text: 'She said, "Come here."', source: "A Book", author: "Someone", length: "epic" as const };
const ctx = (over: Partial<PracticeContext> = {}): Omit<PracticeContext, "options"> => ({
  ...NO_DATA,
  seed: "today:2026-12-29:speed:0",
  layout: getLayout("qwerty"),
  knownKeys: [],
  rules: { onError: "continue", backspace: "free" },
  targetWpm: 40,
  now: 5,
  day: "2026-12-29",
  text: null,
  quotes: [quote],
  ...over,
});
const words = (d: Drill, over: Partial<PracticeContext> = {}) => buildDrill(d, ctx(over))?.parts?.flat().map((t) => t.text) ?? [];
/** Words of five characters, a space among them: what a speed in WPM counts. */
const standardWords = (list: readonly string[]) => (list.join(" ").length + 1) / 5;

describe("buildDrill", () => {
  it("makes a drill about as long as the day asks for", () => {
    for (const mode of ["bigrams", "trigrams", "read-ahead", "slow-steady", "must-correct"]) {
      const length = standardWords(words(drill(mode)));
      expect(length, mode).toBeGreaterThanOrEqual(180);
      // At most one more round of the drill than was asked for: the longest is four sentences.
      expect(length, mode).toBeLessThan(180 + 80);
    }
  });

  it("keeps the rules of the kind of practice", () => {
    expect(buildDrill(drill("must-correct"), ctx())?.built.session.onError).toBe("stopLetter");
    expect(buildDrill(drill("read-ahead"), ctx())?.play.hide).toBe("word");
    expect(buildDrill(drill("slow-steady"), ctx({ averageWpm: 60 }))?.built.pace).toEqual({ wpm: 54, label: "Target pace" });
  });

  it("joins the rounds with a space, and ends with none", () => {
    const tokens = buildDrill(drill("bigrams"), ctx())!.parts!.flat();
    expect(tokens.slice(0, -1).every((t) => t.sep === " ")).toBe(true);
    expect(tokens.at(-1)?.sep).toBe("");
  });

  it("runs top words for its minutes, and leaves bursts in ten parts", () => {
    const timed = buildDrill(drill("top-words", { options: { tier: "200" } }), ctx())!;
    expect(timed.built.session.end).toEqual({ kind: "time", seconds: 180 });
    expect(timed.stream).not.toBeNull();
    expect(buildDrill(drill("bursts", { words: 0, minutes: 2 }), ctx())?.parts).toHaveLength(10);
  });

  it("types a passage once, to its end, and says where it is from", () => {
    const { built, parts } = buildDrill(drill("quotes", { words: 0, options: { length: "epic" } }), ctx())!;
    expect(parts!.flat().map((t) => t.text)).toEqual(["She", "said,", '"Come', 'here."']);
    expect(quoteCredit(built.quote)).toBe("From A Book by Someone.");
    expect(quoteCredit(undefined)).toBeNull();
  });

  it("is the same text for the same day, and another one on another day or when a new one is asked for", () => {
    expect(words(drill("bigrams"))).toEqual(words(drill("bigrams")));
    expect(words(drill("bigrams"))).not.toEqual(words(drill("bigrams"), { seed: "today:2026-12-30:speed:0" }));
  });

  it("is null when there is nothing to type", () => {
    expect(buildDrill(drill("quotes", { words: 0 }), ctx({ quotes: [] }))).toBeNull();
    expect(buildDrill(drill("slow-pairs"), ctx())).toBeNull();
    expect(buildDrill(drill("no-such-mode"), ctx())).toBeNull();
  });

  it("can make every drill a day may ask for", () => {
    const pairStats = { ed: { n: 9, emaMs: 300, emaErr: 0, lastSeen: 1 } };
    for (const wpm of [42, 64, 82, 104, null]) {
      for (const accuracy of [90, 97]) {
        for (const day of ["2026-12-29", "2026-12-30", "2026-12-31"]) {
          for (const d of Object.values(chooseDrills(day, { wpm, accuracy, slowPairs: ["ed"] }))) {
            expect(buildDrill(d, ctx({ pairStats, quotes: [quote, { ...quote, length: "long" }] })), d.mode).not.toBeNull();
          }
        }
      }
    }
  });
});
