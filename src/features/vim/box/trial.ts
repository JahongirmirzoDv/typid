/** One try at a task: the keys pressed so far, what they made, and what is still missing. Times are passed in. */
import type { VimHint, VimTask } from "@/content/vim/types";
import { press } from "@/engine/vim/index";
import { proves, startTask, whatIsMissing, type Missing } from "@/engine/vim/task";
import { parseMarked } from "@/engine/vim/marked";
import type { Pressed, VimEvent, VimKey, VimState } from "@/engine/vim/types";
import type { VimTry } from "../types";

export class Trial {
  readonly start: VimState;
  /** The text to reach is not the one it starts with. */
  readonly changes: boolean;
  state: VimState;
  keys: VimKey[] = [];
  events: VimEvent[] = [];
  /** Null when the goal is reached. */
  missing: Missing | null = "text";
  private firstAt: number | null = null;

  constructor(
    readonly task: VimTask,
    private readonly shownAt: number,
    readonly restarts = 0,
  ) {
    this.start = this.state = startTask(task);
    this.changes = parseMarked(task.goal).lines.join("\n") !== this.start.lines.join("\n");
  }

  get started(): boolean {
    return this.firstAt !== null;
  }

  /** `left`: the key closed Vim before the goal was reached, and the text was brought back. */
  press(key: VimKey, at: number): Pressed & { before: VimState; left: VimState["quit"] } {
    this.firstAt ??= at;
    const before = this.state;
    const pressed = press(before, key);
    this.keys.push(key);
    this.events.push(...pressed.events);
    this.state = pressed.state;
    this.missing = whatIsMissing(this.task, this.state, this.events);
    const left = this.missing === null ? null : this.state.quit;
    if (left) this.comeBack(before, pressed.events);
    return { ...pressed, state: this.state, before, left };
  }

  /** As if the line that closed Vim had been dropped with Esc. Its keys are forgotten: played again, they would close it again. */
  private comeBack(before: VimState, events: readonly VimEvent[]): void {
    const closing = events.findLast((e) => e.type === "command" && !e.replayed);
    this.keys.splice(-(closing?.type === "command" ? closing.keys.length : 1));
    this.events.splice(-events.length);
    this.state = press(before, "<Esc>").state;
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
