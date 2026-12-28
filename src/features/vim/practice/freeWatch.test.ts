import { describe, expect, it } from "vitest";
import { parseKeys } from "@/engine/vim/keys";
import { press } from "@/engine/vim/index";
import { startTask } from "@/engine/vim/task";
import type { VimState } from "@/engine/vim/types";
import { FreeWatch } from "./freeWatch";

const met = new Set(["hjkl", "word-forward", "find", "count-move", "delete-move", "a-word"]);
const start = () => startTask({ start: "▮one two three four five six\nseven\neight" });

function type(watch: FreeWatch, state: VimState, keys: string): VimState {
  for (const key of parseKeys(keys)) {
    const pressed = press(state, key);
    watch.take(key, pressed.state, state);
    state = pressed.state;
  }
  return state;
}

describe("FreeWatch", () => {
  it("sees a slow way in what was pressed since it spoke, and names it once", () => {
    const watch = new FreeWatch();
    const state = type(watch, start(), "llllllll");
    expect(watch.look(met)).toBe("steps-sideways");
    expect(watch.look(met)).toBeNull();
    type(watch, state, "w");
    expect(watch.look(met)).toBeNull();
  });

  it("waits while a command is half typed or words are being written", () => {
    const watch = new FreeWatch();
    let state = type(watch, start(), "xxxxxxd");
    expect(watch.look(met)).toBeNull();
    state = type(watch, state, "wi");
    expect(watch.look(met)).toBeNull();
    type(watch, state, "new<Esc>");
    expect(watch.look(met)).toBe("delete-one-by-one");
  });

  it("begins again when the text was put back", () => {
    const watch = new FreeWatch();
    type(watch, start(), "llll");
    type(watch, start(), "llll");
    // Four steps and four steps are not eight in a row.
    expect(watch.keys).toHaveLength(4);
  });

  it("says nothing about commands that were not met", () => {
    const watch = new FreeWatch();
    type(watch, start(), "llllllll");
    expect(watch.look(new Set(["hjkl"]))).toBeNull();
  });
});
