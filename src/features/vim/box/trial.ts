/** One try at a task: the keys pressed so far, what they made, and what is still missing. Times are passed in. */
import type { VimHint, VimTask } from "@/content/vim/types";
import { press } from "@/engine/vim/index";
import { isResting, proves, sameLines, startTask, whatIsMissing, type Missing } from "@/engine/vim/task";
import { isTextKey, parseKeys } from "@/engine/vim/keys";
import { parseMarked } from "@/engine/vim/marked";
import type { Pressed, VimEvent, VimKey, VimState } from "@/engine/vim/types";
import type { VimTry } from "../types";
import { isTyping, lettersWords, modeName, type Slip } from "./words";

/** A text that an answer types. */
interface Typed {
  keys: VimKey[];
  /** The key that begins it, for a plain `i`. Else the mode it is typed in. */
  begin: string;
}

/**
 * The classic slip of a beginner: letters of the wanted text pressed in Normal mode, where each is a command. It is taken for
 * one when keys in a row spell the start of a text that a good answer types.
 */
class Letters {
  private readonly texts: Typed[] = [];
  /** The keys of the good answers, with null for those that type text. */
  private readonly commands: (VimKey | null)[][] = [];
  private run: VimKey[] = [];
  /** Before the first letter. */
  private from: VimState | null = null;
  private likely = false;

  constructor(task: VimTask) {
    for (const answer of [task.best, ...(task.also ?? [])]) {
      let state = startTask(task);
      let text: Typed = { keys: [], begin: modeName(state.mode) };
      this.texts.push(text);
      const commands: (VimKey | null)[] = [];
      for (const key of parseKeys(answer)) {
        const typing = isTyping(state.mode) && state.pending === "";
        const next = press(state, key).state;
        const types = typing && (isTextKey(key) || key === "<CR>");
        commands.push(types ? null : key);
        if (types) text.keys.push(key);
        else if (isTyping(next.mode)) this.texts.push((text = { keys: [], begin: typing ? text.begin : key === "i" && isResting(state) ? "i" : modeName(next.mode) }));
        state = next;
      }
      this.commands.push(commands);
    }
  }

  forget(): void {
    this.run = [];
    this.from = null;
    this.likely = false;
  }

  /** What to say after this key, or null. It stands until the learner does something else than going on or going back. */
  take(key: VimKey, before: VimState, after: VimState): string | null {
    const back = this.likely && (key === "<Esc>" || key === "u");
    const run = [...this.run, key];
    if (this.from && this.textOf(run)) this.run = run;
    else if (!back) {
      this.forget();
      if (isResting(before) && this.textOf([key])) [this.from, this.run] = [before, [key]];
    }
    const text = this.textOf(this.run);
    if (!this.from || !text) return null;
    this.likely ||= this.isLikely(text, after);
    return this.likely ? lettersWords(after, this.from, this.run[0], text.begin) : null;
  }

  private textOf(run: readonly VimKey[]): Typed | undefined {
    return this.texts.find((text) => run.length > 0 && run.every((key, i) => text.keys[i] === key));
  }

  /** Two letters may well be two commands, so two alone must be a number, or have done something to the text. */
  private isLikely({ keys }: Typed, after: VimState): boolean {
    const n = this.run.length;
    if (n < 2 || this.commands.some((all) => all.some((_, i) => this.run.every((key, j) => all[i + j] === key)))) return false;
    return n > 2 || n === keys.length || /^\d\d$/.test(this.run.join("")) || (!isTyping(after.mode) && !sameLines(after.lines, this.from!.lines));
  }
}

export class Trial {
  readonly start: VimState;
  /** The text to reach is not the one it starts with. */
  readonly changes: boolean;
  state: VimState;
  keys: VimKey[] = [];
  events: VimEvent[] = [];
  /** Null when the goal is reached. A slip when it can be said what went wrong. */
  missing: Missing | Slip | null = "text";
  private readonly goal: readonly string[];
  private readonly letters: Letters;
  private firstAt: number | null = null;

  constructor(
    readonly task: VimTask,
    private readonly shownAt: number,
    private restarted = 0,
  ) {
    this.start = this.state = startTask(task);
    this.goal = parseMarked(task.goal).lines;
    this.changes = !sameLines(this.goal, this.start.lines);
    this.letters = new Letters(task);
  }

  /** What went wrong, in words, when it is known. */
  get slip(): string | null {
    return this.missing && typeof this.missing === "object" ? this.missing.say : null;
  }

  /** How often it was begun again, or left the wrong way: in real Vim nobody brings the text back. */
  get restarts(): number {
    return this.restarted;
  }

  get started(): boolean {
    return this.firstAt !== null;
  }

  /** The task ends by leaving a text as it was: whatever was changed in it is a slip, and there is nothing to save. */
  get nothingToSave(): boolean {
    return this.task.quit === "saved" && !this.changes && !this.start.modified;
  }

  /**
   * `left`: the key closed Vim before the goal was reached, and the text was brought back. `right`: the text was that of the
   * goal after the key.
   */
  press(key: VimKey, at: number): Pressed & { before: VimState; left: VimState["quit"]; right: boolean } {
    this.firstAt ??= at;
    const before = this.state;
    const pressed = press(before, key);
    this.keys.push(key);
    this.events.push(...pressed.events);
    this.state = pressed.state;
    this.missing = whatIsMissing(this.task, this.state, this.events);
    const left = this.missing === null ? null : this.state.quit;
    const right = sameLines(this.state.lines, this.goal);
    const say = this.letters.take(key, before, this.state);
    if (left) this.comeBack(before, pressed.events);
    else if (say && this.missing !== null && !right) this.missing = { say };
    return { ...pressed, state: this.state, before, left, right };
  }

  /** As if the line that closed Vim had been dropped with Esc. Its keys are forgotten: played again, they would close it again. */
  private comeBack(before: VimState, events: readonly VimEvent[]): void {
    const closing = events.findLast((e) => e.type === "command" && !e.replayed);
    this.keys.splice(-(closing?.type === "command" ? closing.keys.length : 1));
    this.events.splice(-events.length);
    this.state = press(before, "<Esc>").state;
    if (this.task.quit) this.restarted++;
    // Three texts must be put back as they were. What should have been thrown away may be saved by now, so there would be
    // nothing left to do. A slip in a text that needs no saving would have to be found and undone. And where the task is to
    // leave a mode, the Esc above has just done it.
    if (this.task.quit === "unsaved" || this.nothingToSave || whatIsMissing(this.task, this.state, this.events) === null) {
      this.keys = [];
      this.events = [];
      this.state = this.start;
    }
    this.letters.forget();
    this.missing = whatIsMissing(this.task, this.state, this.events);
  }

  result(at: number, hint: VimHint, helped: boolean, reached: boolean): VimTry {
    const first = this.firstAt ?? at;
    return {
      task: this.task,
      hint,
      reached,
      proved: reached ? proves(this.task, this.keys) : this.task.proof === undefined,
      keys: this.keys,
      events: this.events,
      helped,
      restarts: this.restarts,
      waitMs: Math.round(first - this.shownAt),
      ms: Math.round(at - first),
    };
  }
}
