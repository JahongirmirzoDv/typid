import { describe, expect, it } from "vitest";
import { vimUnitSteps } from "@/content/vim/index";
import { loadPool } from "@/content/vim/pool/index";
import type { VimTask } from "@/content/vim/types";
import { VIM_STAGES, VIM_UNITS } from "@/content/vim/units";
import { press } from "@/engine/vim/index";
import { isTextKey, parseKeys } from "@/engine/vim/keys";
import { startTask } from "@/engine/vim/task";
import type { VimState } from "@/engine/vim/types";
import { capsOf } from "./caps";
import { isTyping } from "./words";

/** The keys that type a letter, by the engine: into the text, or into a line after : / ?. */
function typedKeys(start: VimState, text: string): { typed: boolean[]; end: VimState } {
  let state = start;
  const typed = parseKeys(text).map((key) => {
    const types = isTextKey(key) && ((isTyping(state.mode) && state.pending === "") || state.prompt !== "");
    state = press(state, key).state;
    return types;
  });
  return { typed, end: state };
}

/** Where the caps put a letter apart as typed although it is a command, or the other way round. */
function wrong(start: VimState, text: string): string[] {
  const { typed } = typedKeys(start, text);
  const keys = parseKeys(text);
  return capsOf(text, start.mode).flatMap((cap) => {
    const own = typed.slice(cap.from, cap.to);
    // The : or / that opens a line stands on the cap of the line.
    if (cap.kind === "text" && [":", "/", "?"].includes(keys[cap.from])) own.shift();
    // A space that is typed alone may be a key.
    const right = cap.kind === "text" ? own.every(Boolean) : !own[0] || keys[cap.from] === " ";
    return right ? [] : [`${text}: ${cap.label}`];
  });
}

describe("the caps of every answer in the course", () => {
  const ofTask = (t: VimTask) => [t.best, ...(t.also ?? [])].flatMap((keys) => wrong(startTask(t), keys));

  it("show what is typed as text and what is a command, in the lessons", () => {
    const bad = VIM_UNITS.flatMap((unit) =>
      (vimUnitSteps(unit.id)?.steps ?? []).flatMap((step) => {
        if (step.kind === "do" || step.kind === "check") return step.tasks.flatMap(ofTask);
        if (step.kind !== "watch") return [];
        let state = startTask({ start: step.start });
        return step.beats.flatMap((beat) => {
          const found = wrong(state, beat.keys);
          state = typedKeys(state, beat.keys).end;
          return found;
        });
      }),
    );
    expect(bad).toEqual([]);
  });

  it.each(VIM_STAGES.map((s) => s.id))("and in the pool of %s", async (stage) => {
    const { tasks } = await loadPool(stage);
    expect(tasks.flatMap(ofTask)).toEqual([]);
  });
});
