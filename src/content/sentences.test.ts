import { describe, expect, it } from "vitest";
import { PANGRAMS, PARAGRAPHS, SENTENCES, TIPS, TRICKY_WORDS } from "./sentences";

const ALPHABET = "abcdefghijklmnopqrstuvwxyz";

function duplicates(xs: readonly string[]): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const x of xs) {
    const key = x.toLowerCase();
    if (seen.has(key)) out.push(x);
    seen.add(key);
  }
  return out;
}

/** Letters of the alphabet that `text` does not contain. */
function missingLetters(text: string): string[] {
  const lower = text.toLowerCase();
  return [...ALPHABET].filter((ch) => !lower.includes(ch));
}

function count(text: string, ch: string): number {
  return text.split(ch).length - 1;
}

describe("the helpers used by these tests", () => {
  it("finds missing letters", () => {
    // "abc xyz" has a b c x y z, so 26 - 6 = 20 letters are missing.
    expect(missingLetters("abc xyz")).toHaveLength(20);
    expect(missingLetters("ABCDEFGHIJKLM nopqrstuvwxyz")).toEqual([]);
  });

  it("finds duplicates without regard to case", () => {
    expect(duplicates(["One.", "two.", "one."])).toEqual(["one."]);
  });
});

describe("SENTENCES", () => {
  it("has at least 500 sentences, none repeated", () => {
    expect(SENTENCES.length).toBeGreaterThanOrEqual(500);
    expect(duplicates(SENTENCES)).toEqual([]);
  });

  it("keeps every sentence between 30 and 90 characters", () => {
    const wrong = SENTENCES.filter((s) => s.length < 30 || s.length > 90);
    expect(wrong).toEqual([]);
  });

  it("uses only letters, spaces and , ' . ? !", () => {
    const wrong = SENTENCES.filter((s) => !/^[A-Za-z ,'.?!]+$/.test(s));
    expect(wrong).toEqual([]);
  });

  it("starts with a capital, ends with . ? or ! and has tidy spacing", () => {
    const wrong = SENTENCES.filter(
      (s) => !/^[A-Z]/.test(s) || !/[a-z][.?!]$/.test(s) || s.includes("  ") || / [,.?!]/.test(s),
    );
    expect(wrong).toEqual([]);
  });

  it("shows every letter of the alphabet in at least 40 different sentences", () => {
    const rare: Record<string, number> = {};
    for (const letter of ALPHABET) {
      const n = SENTENCES.filter((s) => s.toLowerCase().includes(letter)).length;
      if (n < 40) rare[letter] = n;
    }
    expect(rare).toEqual({});
  });
});

describe("PARAGRAPHS", () => {
  it("has at least 60 paragraphs with unique titles and texts", () => {
    expect(PARAGRAPHS.length).toBeGreaterThanOrEqual(60);
    expect(duplicates(PARAGRAPHS.map((p) => p.title))).toEqual([]);
    expect(duplicates(PARAGRAPHS.map((p) => p.text))).toEqual([]);
  });

  it("keeps every paragraph between 350 and 700 characters", () => {
    const wrong = PARAGRAPHS.filter((p) => p.text.length < 350 || p.text.length > 700).map(
      (p) => `${p.title}: ${p.text.length}`,
    );
    expect(wrong).toEqual([]);
  });

  it("gives every paragraph a short title", () => {
    const wrong = PARAGRAPHS.filter(
      (p) => !/^[A-Z][A-Za-z ,'?-]*$/.test(p.title) || p.title.length < 3 || p.title.length > 40,
    ).map((p) => p.title);
    expect(wrong).toEqual([]);
  });

  it("uses only letters, spaces and typewriter punctuation on one line", () => {
    // No digits (numbers are taught later), no curly quotes, no long dashes, no line breaks.
    const wrong = PARAGRAPHS.filter((p) => !/^[A-Za-z ,.'"?!:;()-]+$/.test(p.text)).map(
      (p) => p.title,
    );
    expect(wrong).toEqual([]);
  });

  it("starts with a capital, ends a sentence and has tidy spacing", () => {
    const wrong = PARAGRAPHS.filter(
      (p) =>
        !/^[A-Z"]/.test(p.text) ||
        !/[.?!][")]?$/.test(p.text) ||
        p.text.includes("  ") ||
        / [,.?!:;)]/.test(p.text) ||
        /\( /.test(p.text),
    ).map((p) => p.title);
    expect(wrong).toEqual([]);
  });

  it("closes every quotation mark and bracket it opens", () => {
    const wrong = PARAGRAPHS.filter(
      (p) => count(p.text, '"') % 2 !== 0 || count(p.text, "(") !== count(p.text, ")"),
    ).map((p) => p.title);
    expect(wrong).toEqual([]);
  });

  it('spreads " : ; - ( ) across the set', () => {
    // At least 10 of the 60+ paragraphs (about one in six) practise each mark.
    for (const mark of ['"', ":", ";", "-", "(", ")"]) {
      const n = PARAGRAPHS.filter((p) => p.text.includes(mark)).length;
      expect(n, `paragraphs containing ${mark}`).toBeGreaterThanOrEqual(10);
    }
  });
});

describe("PANGRAMS", () => {
  it("has at least 25 pangrams, none repeated", () => {
    expect(PANGRAMS.length).toBeGreaterThanOrEqual(25);
    expect(duplicates(PANGRAMS)).toEqual([]);
  });

  it("uses all 26 letters in every one", () => {
    const wrong = PANGRAMS.filter((p) => missingLetters(p).length > 0).map(
      (p) => `${p} (missing ${missingLetters(p).join("")})`,
    );
    expect(wrong).toEqual([]);
  });

  it("is written as an ordinary sentence of at most 110 characters", () => {
    const wrong = PANGRAMS.filter(
      (p) =>
        !/^[A-Z][A-Za-z ,']+[.?!]$/.test(p) || p.includes("  ") || / ,/.test(p) || p.length > 110,
    );
    expect(wrong).toEqual([]);
  });
});

describe("TRICKY_WORDS", () => {
  it("has at least 150 lower-case words, none repeated", () => {
    expect(TRICKY_WORDS.length).toBeGreaterThanOrEqual(150);
    expect(duplicates(TRICKY_WORDS)).toEqual([]);
    const wrong = TRICKY_WORDS.filter((w) => !/^[a-z]{4,}$/.test(w));
    expect(wrong).toEqual([]);
  });

  it("includes the classics", () => {
    for (const word of ["rhythm", "necessary", "separate"]) {
      expect(TRICKY_WORDS).toContain(word);
    }
  });
});

describe("TIPS", () => {
  it("has exactly 40 tips, none repeated", () => {
    expect(TIPS).toHaveLength(40);
    expect(duplicates(TIPS)).toEqual([]);
  });

  it("makes each tip one sentence of at most 110 characters", () => {
    // One sentence: a capital, no sentence-ending mark inside, one full stop at the end.
    const wrong = TIPS.filter((t) => !/^[A-Z][^.?!]+\.$/.test(t) || t.length > 110);
    expect(wrong).toEqual([]);
  });
});
