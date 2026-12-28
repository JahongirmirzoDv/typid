/** Holds a state of the practice engine against what real Vim answered. Used by the tests and by `scripts/vim-fuzz.mjs`. */
import { createVim, formatMarked, press, run, type Mode, type VimState } from "./index";
import { wanted, type Ed } from "./state";

/** A question to Vim and its answer, as `scripts/vim-judge.mjs` gives it. */
export interface Golden {
  text: string;
  keys: string;
  lines?: string[];
  cursor?: [number, number];
  mode?: string;
  want?: number;
  top?: number;
  anchor?: [number, number];
  registers?: Record<string, [text: string, type: string]>;
  search?: string;
  error?: string;
  /** The last command was still waiting for a key. */
  pending?: true;
}

const MODES: Readonly<Record<Mode, string>> = {
  normal: "n", "insert-normal": "niI", insert: "i", replace: "R", visual: "v", "visual-line": "V", "visual-block": "\u0016", command: "c", search: "c",
};

/** The wanted column as Vim counts it: from 1, and a huge number behind "$". The engine keeps more than `VimState` tells. */
function wantOf(state: VimState): number {
  const want = wanted({ ...(state as Ed) });
  return want === Infinity ? 2147483647 : want + 1;
}

/** The judge looks at the cursor while text is typed, but at the lines after leaving Insert mode, when an indent with nothing behind it is gone. */
function textOf(state: VimState): readonly string[] {
  const { session } = state as Ed;
  return session ? press({ ...state, session: { ...session, count: 1 } } as VimState, "<Esc>").state.lines : state.lines;
}

/** What differs, one line for each thing; empty when all is the same. */
export function differences(asked: Golden): string[] {
  const fresh = createVim(asked.text);
  // The judge's Vim starts with an empty text in its registers, which can be put. A new one has nothing at all.
  const empty = { text: "", kind: "char" } as const;
  const { state } = run({ ...fresh, registers: { '"': empty, "0": empty } }, asked.keys);
  if (asked.pending) return state.pending === "" && state.commandLine === "" ? ["wanted a command that waits for more keys"] : [];
  const out: string[] = [];
  const say = (what: string, wanted: unknown, got: unknown) => {
    if (JSON.stringify(wanted) !== JSON.stringify(got)) out.push(`${what}: wanted ${JSON.stringify(wanted)}, got ${JSON.stringify(got)}`);
  };
  const [line, col] = asked.cursor ?? [0, 0];
  say("text", formatMarked(asked.lines ?? [], { line, col }), formatMarked(textOf(state).map((l) => l.replaceAll("\u0000", "\n")), state.cursor));
  // Vim calls it "no" while an operator waits for its move.
  if (asked.mode?.startsWith("no")) say("mode", true, state.mode.endsWith("normal") && state.pending !== "");
  else say("mode", asked.mode, state.mode === "insert-normal" && (state as Ed).aside?.replace ? "niR" : MODES[state.mode]);
  if (asked.anchor && /^[vV\u0016]$/.test(asked.mode ?? "")) say("anchor", asked.anchor, state.anchor && [state.anchor.line, state.anchor.col]);
  if (asked.want !== undefined && state.lines.length > 0) say("wanted column", asked.want, wantOf(state));
  if (asked.top !== undefined) say("top", asked.top, state.top);
  if (asked.search !== undefined) say("search", asked.search, state.registers["/"]?.text ?? "");
  const theirs = asked.registers ?? {};
  const names = new Set([...Object.keys(theirs), ...Object.keys(state.registers)]);
  for (const name of [...names].sort()) {
    // The judge does not tell what is in "." and ":".
    if (!/^["0-9a-z+-]$/.test(name)) continue;
    // Special keys, which only Vim itself can read.
    if (theirs[name]?.[0].includes("\uFFFD")) continue;
    const slot = state.registers[name];
    const got = slot && (slot.text !== "" || slot.kind === "line") ? [slot.text.replaceAll("\u0000", "\n") + (slot.kind === "line" ? "\n" : ""), { char: "v", line: "V", block: "\u0016" }[slot.kind]] : null;
    const should = theirs[name] ? [theirs[name][0], theirs[name][1].replace(/\d+$/, "")] : null;
    say(`register ${name}`, should, got);
  }
  return out;
}
