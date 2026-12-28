import { describe, expect, it } from "vitest";
import { createVim, formatMarked, press, run, type CommandEvent, type VimState } from "./index";
import { workOf } from "./testTime";

/** The golden files hold what the text becomes. Here is the rest of the contract in types.ts. */
const after = (text: string, keys: string): VimState => run(createVim(text), keys).state;
const commands = (text: string, keys: string): CommandEvent[] => run(createVim(text), keys).events.filter((e): e is CommandEvent => e.type === "command");
const last = (text: string, keys: string): CommandEvent => commands(text, keys).at(-1) as CommandEvent;
const shown = (state: VimState): string => formatMarked(state.lines, state.cursor);
const STOPPED = "That would never end, so it was stopped.";

describe("nothing goes on for ever", () => {
  /** The best of three tries: a busy machine makes one slow, a slow engine all of them. */
  const timed = (text: string, keys: string) => {
    const tries = [1, 2, 3].map(() => {
      const { result, ms } = workOf(() => run(createVim(text), keys));
      return { state: result.state, took: ms };
    });
    return tries.reduce((best, t) => (t.took < best.took ? t : best));
  };

  it("stops a recording that plays itself, and leaves the text as it was", () => {
    // The first @a plays an empty register while recording, so only the last one can run on.
    const { state, took } = timed("▮a b c d", "qaqqahl@aq@a");
    expect(took).toBeLessThan(100);
    expect(state.lines).toEqual(["a b c d"]);
    expect(state.mode).toBe("normal");
  });

  it("says so when a recording only ever adds", () => {
    const { state, took } = timed("▮a", "qaqqaix<Esc>@aq@a");
    // One x from recording it; the playing is stopped and taken back.
    expect(state.lines).toEqual(["xa"]);
    expect(state.message).toBe(STOPPED);
    expect(took).toBeLessThan(400);
  });

  it("refuses a count that would fill the memory, and the next Esc works", () => {
    const { state, took } = timed("▮a", "99999999ix<Esc>");
    expect(took).toBeLessThan(100);
    expect(state.message).toBe(STOPPED);
    expect(run(state, "<Esc>").state.mode).toBe("normal");
  });

  it("runs :g over two thousand lines at once", () => {
    const text = Array.from({ length: 2000 }, (_, i) => `line ${i}`).join("\n");
    const { state, took } = timed(text, ":g/5$/d<CR>");
    // One line in ten ends in 5: 2000 - 200.
    expect(state.lines).toHaveLength(1800);
    expect(took).toBeLessThan(1000);
  });
});

describe("a state is never changed", () => {
  it("keeps the old one as it was, and shares what did not change", () => {
    const begin = createVim("▮one\ntwo\nthree");
    const seen = JSON.stringify(begin);
    const next = run(begin, 'x"ayyjp:s/t/T/<CR>vjd').state;
    expect(JSON.stringify(begin)).toBe(seen);
    expect(next.lines).not.toEqual(begin.lines);
    expect(press(begin, "l").state.lines).toBe(begin.lines);
  });

  it("goes on from any earlier state", () => {
    const typed = after("▮ab", "ix");
    expect(shown(run(typed, "y<Esc>").state)).toBe("x▮yab");
    expect(shown(run(typed, "z<Esc>").state)).toBe("x▮zab");
  });
});

describe("events", () => {
  it("tells one command with its counts, operator and places", () => {
    // 2 times 3 words; the cursor stays, the keys are d with both counts and w.
    expect(last("▮a b c d e f g", "2d3w")).toEqual({
      type: "command", keys: ["2", "d", "3", "w"], typed: 0, mode: "normal", register: null, count: 6, operator: "d", name: "w", arg: null,
      failed: false, unknown: false, changed: true, from: { line: 0, col: 0 }, to: { line: 0, col: 0 }, replayed: false,
    });
  });

  it("tells of typing at the Esc, after the Esc itself", () => {
    const { events } = run(createVim("▮a"), "cwhi<BS>o<Esc>");
    expect(events.map((e) => (e.type === "mode" ? `${e.from}>${e.to}` : e.type === "insert-key" ? e.key : `${e.operator} ${e.name} ${e.typed}`))).toEqual([
      // h, i, <BS> and o were typed: 4.
      "normal>insert", "<BS>", "<Esc>", "c w 4", "insert>normal",
    ]);
  });

  it.each([
    ["dd", "d", "line"], ["gUU", "gU", "line"], [">>", ">", "line"], ["di)", "d", "i("], ["daB", "d", "a{"], ["x", null, "x"], ["D", null, "D"], ["~", null, "~"],
    ["vx", "d", "selection"], ["vs<Esc>", "c", "selection"], ["vU", "gU", "selection"], ["v~", "g~", "selection"], ["Vp", "p", "selection"], 
    [":g!/x/d<CR>", null, ":v"], [":co$<CR>", null, ":t"], [":delete<CR>", null, ":d"], [":2<CR>", null, ":"], ["qa", null, "q"], ["ZZ", null, "ZZ"],
  ])("names %s", (keys, operator, name) => {
    const event = commands("f(▮x)\n{y}\nz", `yl${keys}`)[keys.startsWith("v") || keys.startsWith("V") ? 2 : 1];
    expect(keys === ":g!/x/d<CR>" ? last("f(▮x)\n{y}\nz", keys) : event).toMatchObject({ operator, name });
  });

  it("names o on a selection", () => {
    expect(last("▮a\nb", "vjo")).toMatchObject({ operator: null, name: "o", mode: "visual" });
  });

  it("puts '<,'> in the line of a selection", () => {
    expect(last("▮a\nb", "Vj:s/a/c/<CR>")).toMatchObject({ name: ":s", arg: "'<,'>s/a/c/" });
  });

  it("marks what a macro played, but not the @ itself", () => {
    expect(commands("▮abcd", "qaxq@a").map((e) => `${e.name}${e.replayed ? " replayed" : ""}`).sort()).toEqual(["@", "q", "q", "x", "x replayed"]);
  });

  it("tells failed commands, and an Esc with nothing to drop", () => {
    expect(last("▮ab", "fz")).toMatchObject({ name: "f", arg: "z", failed: true, unknown: false, changed: false });
    expect(last("▮ab", "<Esc>")).toMatchObject({ name: "<Esc>", failed: true });
    expect(last("▮ab", "2d<Esc>")).toMatchObject({ name: "<Esc>", failed: false });
  });

  it.each(["==", "gqq", "gcc", "gc2j", "vgc", "gd", "!!", "za", "zfj", "<C-w>w", "<C-z>", "q:", "q/", ":e x<CR>", ":h<CR>", ":!ls<CR>", ":sp<CR>", ":%s/a/b/c<CR>"])("does not know %s, and changes nothing", (keys) => {
    const { state, events } = run(createVim("▮ab"), keys);
    expect(events.some((e) => e.type === "command" && e.unknown && e.failed)).toBe(true);
    expect(state.lines).toEqual(["ab"]);
    expect(state.message).not.toBe("");
  });

  it("reads gcc to its end, so that the second c does not begin a change", () => {
    const { state } = run(createVim("▮ab"), "gcc");
    expect(state.pending).toBe("");
    expect(run(createVim("▮ab\ncd"), "gc").state.pending).toBe("gc");
  });
});

describe("L with a count that leads above the window", () => {
  it("stops at the first line shown, but an action goes on to the line itself", () => {
    // Ctrl-d and zt: only the second of two lines is still in the window. Tried in Vim 9.1.
    expect(after("▮one\ntwo", "<C-d>zt2L")).toMatchObject({ cursor: { line: 1, col: 0 }, top: 1 });
    expect(after("▮one\ntwo", "<C-d>zt2gUL")).toMatchObject({ lines: ["ONE", "TWO"], cursor: { line: 0, col: 0 }, top: 0 });
  });
});

describe("what Vim says", () => {
  it.each([["2d3", "2d3"], ['"a', '"a'], ["g", "g"], ["12<Del>", "1"], ["d1<Del>", "d"], ["dd", ""]])("shows the keys that wait: %s", (keys, pending) => {
    expect(after("▮a\nb", keys).pending).toBe(pending);
  });

  it.each([
    ["/zz<CR>", "E486: Pattern not found: zz"],
    [":nonsense<CR>", "E492: Not an editor command: nonsense"],
    // A real command, which /vim/exit/ tells people to use.
    [":cq<CR>", "This practice box does not know that command yet."],
    ["x:q<CR>", "E37: No write since last change (add ! to override)"],
    ["4dd", "--No lines in buffer--"],
    ["3dd", "3 fewer lines"],
    ["3yyP", "3 more lines"],
    ["G/a<CR>", "search hit BOTTOM, continuing at TOP"],
    ["?a<CR>", "search hit TOP, continuing at BOTTOM"],
  ])("after %s", (keys, message) => {
    expect(after("▮a1\nb\na2\nc", keys).message).toBe(message);
  });

  it("lists registers and marks until the next key", () => {
    const state = after("▮one two", '"adw:reg a<CR>');
    expect(state.output.join("\n")).toContain("one ");
    expect(press(state, "l").state.output).toEqual([]);
    expect(after("▮one", "mb:marks<CR>").output.join("\n")).toMatch(/ b +1 +0 one/);
  });
});

describe("leaving", () => {
  it.each([
    [":q<CR>", "saved"], [":wq<CR>", "saved"], ["xZZ", "saved"], ["x:x<CR>", "saved"], ["x:q!<CR>", "unsaved"], ["xZQ", "unsaved"], ["x:qa!<CR>", "unsaved"], ["x:q<CR>", null], ["x:w<CR>:q<CR>", "saved"],
  ])("%s", (keys, quit) => {
    expect(after("▮ab", keys).quit).toBe(quit);
  });

  it("knows whether the text was saved", () => {
    expect(after("▮ab", "x").modified).toBe(true);
    expect(after("▮ab", "xu").modified).toBe(false);
    expect(after("▮ab", "x:w<CR>").modified).toBe(false);
    expect(after("▮ab", "x:w<CR>u").modified).toBe(true);
  });
});
