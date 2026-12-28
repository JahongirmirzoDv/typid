/**
 * Where the learner is in the model answer. The answer is a help, not a rule: any way that still leads to the goal keeps
 * its place, and a step aside is answered with the way back.
 */
import type { VimTask } from "@/content/vim/types";
import { press } from "@/engine/vim/index";
import { parseKeys } from "@/engine/vim/keys";
import { isReached, isResting, sameLines, startTask } from "@/engine/vim/task";
import type { VimEvent, VimKey, VimState } from "@/engine/vim/types";

export interface Place {
  /** Index of the key to press next. */
  at: number;
  /** Set while the rest of the answer does not lead to the goal from here. */
  aside: {
    /** Keys pressed since the answer was left. */
    n: number;
    /** What leads back to it; null when starting again is shorter. */
    back: readonly VimKey[] | null;
  } | null;
}

const samePos = (a: VimState["cursor"] | null, b: VimState["cursor"] | null) => a?.line === b?.line && a?.col === b?.col;

/** The two look the same to the learner. */
function looksSame(a: VimState, b: VimState): boolean {
  return (
    a.mode === b.mode &&
    a.pending === b.pending &&
    a.prompt === b.prompt &&
    a.commandLine === b.commandLine &&
    a.recording === b.recording &&
    a.top === b.top &&
    samePos(a.cursor, b.cursor) &&
    samePos(a.anchor, b.anchor) &&
    a.lines.length === b.lines.length &&
    a.lines.every((line, i) => line === b.lines[i])
  );
}

/** Short ways back, the first that works is offered. */
const STEPS_BACK: readonly (readonly VimKey[])[] = [["<Esc>"], ["u"], ["h"], ["l"], ["k"], ["j"], ["<Esc>", "u"], ["u", "u"], ["b"], ["w"], ["h", "h"], ["l", "l"], ["k", "k"], ["j", "j"]];
const undoes = (keys: readonly VimKey[]) => Number(keys.includes("u"));
/** The same with those that take a change back at the end. */
const STEPS_WITHOUT_LOSS = STEPS_BACK.toSorted((a, b) => undoes(a) - undoes(b));
const MOST_BACKSPACES = 12;

export class Guide {
  readonly keys: readonly VimKey[];
  /** What the text is before each key of the answer, and after the last. */
  private readonly states: VimState[];
  private place: Place = { at: 0, aside: null };
  /** Keys pressed off the answer since the place was last looked for. */
  private off = 0;

  constructor(private readonly task: VimTask) {
    this.keys = parseKeys(task.best);
    this.states = [startTask(task)];
    for (const key of this.keys) this.states.push(press(this.states[this.states.length - 1], key).state);
  }

  /** Counts a key. Cheap, for the moment of the press. */
  press(key: VimKey): void {
    const { at, aside } = this.place;
    if (!aside && this.off === 0 && key === this.keys[at]) this.place = { at: at + 1, aside: null };
    else this.off++;
  }

  /** Where the learner is. After a key that is not in the answer this tries many ways, so it is for after the drawing. */
  find(state: VimState, events: readonly VimEvent[]): Place {
    if (this.off === 0) return this.place;
    const { at, aside } = this.place;
    const found = this.indexOf(state, events, at);
    this.place = found !== null ? { at: found, aside: null } : { at, aside: { n: (aside?.n ?? 0) + this.off, back: this.wayBack(state, events, at) } };
    this.off = 0;
    return this.place;
  }

  /** From the text alone, for somebody who asks in the middle. */
  locate(state: VimState, events: readonly VimEvent[]): Place {
    this.reset();
    this.off = 1;
    return this.find(state, events);
  }

  reset(): void {
    this.place = { at: 0, aside: null };
    this.off = 0;
  }

  /** The place in the answer that this text stands for, best the one just after `near`. */
  private indexOf(state: VimState, events: readonly VimEvent[], near: number): number | null {
    const order = [near + 1, near, ...this.keys.map((_, i) => this.keys.length - 1 - i)].filter((i) => i < this.keys.length);
    const same = order.find((i) => looksSame(state, this.states[i]) && this.leads(state, events, i));
    if (same !== undefined) return same;
    // The cursor may stand elsewhere in the same word, for example.
    if (!isResting(state)) return null;
    return order.find((i) => i <= near + 1 && isResting(this.states[i]) && this.leads(state, events, i)) ?? null;
  }

  /** Whether the answer from its key `i` on reaches the goal from here. */
  private leads(state: VimState, events: readonly VimEvent[], i: number): boolean {
    const all = [...events];
    let now = state;
    for (const key of this.keys.slice(i)) {
      const pressed = press(now, key);
      now = pressed.state;
      all.push(...pressed.events);
    }
    return isReached(this.task, now, all);
  }

  private wayBack(state: VimState, events: readonly VimEvent[], near: number): readonly VimKey[] | null {
    const typing = state.prompt !== "" || state.mode === "insert" || state.mode === "replace";
    const leadsBack = (keys: readonly VimKey[]): boolean => {
      const all = [...events];
      let now = state;
      for (const key of keys) {
        const pressed = press(now, key);
        now = pressed.state;
        all.push(...pressed.events);
      }
      return this.indexOf(now, all, near) !== null;
    };
    if (typing) {
      const erase: VimKey[] = [];
      let now = state;
      while (erase.length < MOST_BACKSPACES) {
        erase.push("<BS>");
        const next = press(now, "<BS>").state;
        if (looksSame(next, now)) break;
        now = next;
        if (this.states.some((s) => looksSame(s, now)) && leadsBack(erase)) return erase;
      }
    }
    // After a wrong move the text is still right: u would lead back as well, but it takes away a good change.
    const steps = sameLines(state.lines, this.states[near].lines) ? STEPS_WITHOUT_LOSS : STEPS_BACK;
    return steps.find(leadsBack) ?? null;
  }
}
