import { describe, expect, it } from "vitest";
import { keysOf, rowKeys } from "../keys";
import { PRINTABLE, type Layout, type LayoutId, type Row } from "../types";
import { colemak } from "./colemak";
import { colemakDh } from "./colemak-dh";
import { dvorak } from "./dvorak";
import { LAYOUTS, LAYOUT_IDS, getLayout, storeOf } from "./index";
import { qwerty } from "./qwerty";
import { qwertyUk } from "./qwerty-uk";
import { workman } from "./workman";

const charCodes = (layout: Layout) => keysOf(layout).filter((k) => k.kind === "char").map((k) => k.code);
const IDS: LayoutId[] = ["qwerty", "qwerty-uk", "dvorak", "colemak", "colemak-dh", "workman"];
/** What a UK keyboard prints beyond the 94 characters of the course. */
const UK_EXTRAS = "£¬";

/** What one row of character keys prints, left to right, as one string. */
function rowText(layout: Layout, row: Row, shifted: boolean): string {
  return rowKeys(row, layout)
    .filter((k) => k.kind === "char")
    .map((k) => layout.chars[k.code][shifted ? 1 : 0])
    .join("");
}

/**
 * The four character rows as they are printed in each layout's public
 * documentation, typed here a second time, independently of the layout files.
 * Each entry is [unshifted, shifted]; rows run from the key left of 1 (number),
 * the key right of Tab (top), right of Caps Lock (home) and right of Shift (bottom).
 */
const DOCUMENTED: Record<LayoutId, Record<"number" | "top" | "home" | "bottom", [string, string]>> = {
  qwerty: {
    number: ["`1234567890-=", "~!@#$%^&*()_+"],
    top: ["qwertyuiop[]\\", "QWERTYUIOP{}|"],
    home: ["asdfghjkl;'", 'ASDFGHJKL:"'],
    bottom: ["zxcvbnm,./", "ZXCVBNM<>?"],
  },
  // The Windows "United Kingdom" layout (KLID 00000809): " and @ change places, the pound sign is above
  // 3, # ~ sit left of Enter and \\ | on the extra key beside the left Shift. The top row ends at ].
  "qwerty-uk": {
    number: ["`1234567890-=", '¬!"£$%^&*()_+'],
    top: ["qwertyuiop[]", "QWERTYUIOP{}"],
    home: ["asdfghjkl;'#", "ASDFGHJKL:@~"],
    bottom: ["\\zxcvbnm,./", "|ZXCVBNM<>?"],
  },
  // Dvorak (ANSI X3.207 "US Dvorak"): brackets move to the number row, the
  // vowels to the left home row, and - _ sits right of S.
  dvorak: {
    number: ["`1234567890[]", "~!@#$%^&*(){}"],
    top: ["',.pyfgcrl/=\\", '"<>PYFGCRL?+|'],
    home: ["aoeuidhtns-", "AOEUIDHTNS_"],
    bottom: [";qjkxbmwvz", ":QJKXBMWVZ"],
  },
  // Colemak (2006): 17 keys move from QWERTY; ; : goes to the P position.
  colemak: {
    number: ["`1234567890-=", "~!@#$%^&*()_+"],
    top: ["qwfpgjluy;[]\\", "QWFPGJLUY:{}|"],
    home: ["arstdhneio'", 'ARSTDHNEIO"'],
    bottom: ["zxcvbkm,./", "ZXCVBKM<>?"],
  },
  // Colemak-DH, ANSI variant: D and H leave the centre column, M is on the home
  // row, and the left bottom row is X C D V with Z in the middle.
  "colemak-dh": {
    number: ["`1234567890-=", "~!@#$%^&*()_+"],
    top: ["qwfpbjluy;[]\\", "QWFPBJLUY:{}|"],
    home: ["arstgmneio'", 'ARSTGMNEIO"'],
    bottom: ["xcdvzkh,./", "XCDVZKH<>?"],
  },
  // Workman (2010).
  workman: {
    number: ["`1234567890-=", "~!@#$%^&*()_+"],
    top: ["qdrwbjfup;[]\\", "QDRWBJFUP:{}|"],
    home: ["ashtgyneoi'", 'ASHTGYNEOI"'],
    bottom: ["zxmcvkl,./", "ZXMCVKL<>?"],
  },
};

describe("LAYOUTS", () => {
  it("offers the six layouts, each under its own id", () => {
    expect(LAYOUT_IDS).toEqual(IDS);
    expect(Object.keys(LAYOUTS).sort()).toEqual([...IDS].sort());
    for (const id of IDS) {
      expect(LAYOUTS[id].id).toBe(id);
      expect(LAYOUTS[id].name).not.toBe("");
      expect(getLayout(id)).toBe(LAYOUTS[id]);
    }
    expect(LAYOUTS.qwerty).toBe(qwerty);
    expect(LAYOUTS["qwerty-uk"]).toBe(qwertyUk);
    expect(LAYOUTS.dvorak).toBe(dvorak);
    expect(LAYOUTS.colemak).toBe(colemak);
    expect(LAYOUTS["colemak-dh"]).toBe(colemakDh);
    expect(LAYOUTS.workman).toBe(workman);
  });

  it("gives each layout a name a learner would recognise", () => {
    expect(IDS.map((id) => LAYOUTS[id].name)).toEqual(["QWERTY", "QWERTY (UK)", "Dvorak", "Colemak", "Colemak-DH", "Workman"]);
  });

  for (const id of IDS) {
    describe(id, () => {
      const layout = LAYOUTS[id];

      it("covers exactly the character keys of its keyboard", () => {
        // 47 keys, and the extra one beside the left Shift on a UK keyboard.
        expect(charCodes(layout)).toHaveLength(id === "qwerty-uk" ? 48 : 47);
        expect(Object.keys(layout.chars).sort()).toEqual([...charCodes(layout)].sort());
      });

      it("maps the 94 printable characters, each once", () => {
        // 47 keys × 2 (plain and with Shift) = 94 = PRINTABLE.length. A UK keyboard has 48 × 2 = 96: £ and ¬ as well.
        const extras = id === "qwerty-uk" ? UK_EXTRAS : "";
        const all = Object.values(layout.chars).flat();
        expect(PRINTABLE).toHaveLength(94);
        expect(all).toHaveLength(94 + extras.length);
        expect(new Set(all).size).toBe(all.length);
        expect([...all].sort()).toEqual([...PRINTABLE, ...extras].sort());
      });

      it("puts each capital on the key of its small letter", () => {
        for (const [code, [plain, shifted]] of Object.entries(layout.chars)) {
          if (/[a-z]/.test(plain)) expect(shifted, code).toBe(plain.toUpperCase());
          else expect(shifted, code).not.toMatch(/[a-zA-Z]/);
        }
      });

      it("matches its documented rows", () => {
        for (const row of ["number", "top", "home", "bottom"] as const) {
          expect(rowText(layout, row, false), `${row} row`).toBe(DOCUMENTED[id][row][0]);
          expect(rowText(layout, row, true), `${row} row with Shift`).toBe(DOCUMENTED[id][row][1]);
        }
      });
    });
  }

  it("passes the QWERTY spot checks", () => {
    expect(qwerty.chars.KeyE).toEqual(["e", "E"]);
    expect(qwerty.chars.Digit4).toEqual(["4", "$"]);
    expect(qwerty.chars.Slash).toEqual(["/", "?"]);
    expect(qwerty.chars.Backquote).toEqual(["`", "~"]);
    expect(qwerty.chars.Quote).toEqual(["'", '"']);
    expect(qwerty.chars.Backslash).toEqual(["\\", "|"]);
  });

  it("puts the well-known keys of the other layouts where their designers did", () => {
    // Dvorak: the home row is AOEU IDHTNS, so D-position prints e and J-position prints h.
    expect(dvorak.chars.KeyD).toEqual(["e", "E"]);
    expect(dvorak.chars.KeyJ).toEqual(["h", "H"]);
    expect(dvorak.chars.KeyQ).toEqual(["'", '"']);
    expect(dvorak.chars.Minus).toEqual(["[", "{"]);
    expect(dvorak.chars.KeyZ).toEqual([";", ":"]);
    // Colemak: home row ARST D H NEIO; the S-position prints r, the P-position ; and :.
    expect(colemak.chars.KeyS).toEqual(["r", "R"]);
    expect(colemak.chars.KeyP).toEqual([";", ":"]);
    expect(colemak.chars.Semicolon).toEqual(["o", "O"]);
    // Colemak-DH: M on the home row at the H-position, H below it at the M-position,
    // D at the C-position, Z at the B-position (ANSI).
    expect(colemakDh.chars.KeyH).toEqual(["m", "M"]);
    expect(colemakDh.chars.KeyM).toEqual(["h", "H"]);
    expect(colemakDh.chars.KeyC).toEqual(["d", "D"]);
    expect(colemakDh.chars.KeyB).toEqual(["z", "Z"]);
    // Workman: home row ASHT G Y NEOI.
    expect(workman.chars.KeyD).toEqual(["h", "H"]);
    expect(workman.chars.Semicolon).toEqual(["i", "I"]);
    expect(workman.chars.KeyC).toEqual(["m", "M"]);
  });

  it("keeps the digits on the number row in every layout", () => {
    for (const id of IDS) {
      expect(rowText(LAYOUTS[id], "number", false).slice(1, 11), id).toBe("1234567890");
      expect(rowText(LAYOUTS[id], "number", true).slice(1, 11), id).toBe(id === "qwerty-uk" ? '!"£$%^&*()' : "!@#$%^&*()");
    }
  });
});

describe("storeOf", () => {
  it("keeps what is known about the keys of both QWERTYs under one name", () => {
    expect(storeOf("qwerty")).toBe("qwerty");
    expect(storeOf("qwerty-uk")).toBe("qwerty");
  });

  it("keeps every other layout under its own name, one from a newer version included", () => {
    for (const id of ["dvorak", "colemak", "colemak-dh", "workman", "bepo"]) expect(storeOf(id)).toBe(id);
  });
});
