/** One sentence of "Say it": the keys so far, and whether they are the command it asks for. Pure. */
import { isSaid } from "@/engine/vim/generate";
import type { SayItem } from "@/engine/vim/generate.types";
import { press, run } from "@/engine/vim/index";
import { startTask } from "@/engine/vim/task";
import type { VimKey, VimState } from "@/engine/vim/types";

export type Verdict =
  | "right"
  /** A command has ended, and it was another one. */
  | "wrong"
  /** Esc: the learner begins again. */
  | "dropped"
  /** Not finished yet. */
  | null;

export class SayTrial {
  readonly start: VimState;
  /** What the keys have made of the text. Not shown before the answer is complete. */
  state: VimState;
  keys: VimKey[] = [];

  constructor(readonly item: SayItem) {
    this.start = this.state = startTask(item);
  }

  press(key: VimKey): Verdict {
    this.keys = [...this.keys, key];
    if (key === "<Esc>" && !isSaid(this.item, this.keys)) {
      this.reset();
      return "dropped";
    }
    this.state = press(this.state, key).state;
    const { pending, prompt, mode } = this.state;
    if (pending !== "" || prompt !== "") return null;
    if (isSaid(this.item, this.keys)) return "right";
    // Whoever selects first is still on the way.
    return mode.startsWith("visual") ? null : "wrong";
  }

  /** The keys left everything as it was. */
  get didNothing(): boolean {
    const { start, state } = this;
    return state.lines.join("\n") === start.lines.join("\n") && state.cursor.line === start.cursor.line && state.cursor.col === start.cursor.col && state.mode === start.mode;
  }

  reset(): void {
    this.keys = [];
    this.state = this.start;
  }

  /** The text after the right command. */
  answer(): VimState {
    return run(this.start, this.item.best).state;
  }
}
