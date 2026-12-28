import { describe, expect, it } from "vitest";
import type { VimHint, VimTask } from "@/content/vim/types";
import type { CommandEvent } from "@/engine/vim/types";
import { marksOfTry, type TryFacts } from "./rules";
import type { VimTry } from "./types";

const TASK: VimTask = { say: "Delete up to the comma.", start: "one ▮two, three", goal: "one , three", best: "dt,", skills: ["operate-find", "find", "delete-move"] };

const command = (over: Partial<CommandEvent> = {}): CommandEvent => ({
  type: "command",
  keys: [],
  typed: 0,
  mode: "normal",
  register: null,
  count: null,
  operator: null,
  name: "@",
  arg: "a",
  failed: false,
  unknown: false,
  changed: true,
  from: { line: 0, col: 0 },
  to: { line: 0, col: 0 },
  replayed: false,
  ...over,
});

const aTry = (hint: VimHint, over: Partial<VimTry> = {}): VimTry => ({ task: TASK, hint, reached: true, proved: true, keys: [], events: [], helped: false, restarts: 0, waitMs: 0, ms: 5000, ...over });
/** As "do+find" for a right answer and "choose-find" for a miss. */
const marks = (t: VimTry, facts: Partial<TryFacts> = {}) =>
  marksOfTry(t, { used: ["operate-find", "delete-move"], rating: "par", ...facts }).map((m) => `${m.light}${m.right ? "+" : "-"}${m.skill}`);

describe("what a try says about the commands of its task", () => {
  it("is nothing while the keys are shown", () => {
    expect(marks(aTry("guided"))).toEqual([]);
    expect(marks(aTry("guided", { reached: false }))).toEqual([]);
  });

  it("is only good news where the keys may be asked for", () => {
    expect(marks(aTry("prompted"))).toEqual(["do+operate-find", "do+delete-move"]);
    expect(marks(aTry("prompted", { helped: true }))).toEqual([]);
    expect(marks(aTry("prompted", { reached: false }))).toEqual([]);
    expect(marks(aTry("prompted"), { used: [], rating: "long" })).toEqual([]);
  });

  it("is Do and Choose for each command that was used, without help and at a good price", () => {
    expect(marks(aTry("unaided"))).toEqual(["do+operate-find", "do+delete-move", "choose+operate-find", "choose+delete-move"]);
    expect(marks(aTry("unaided"), { rating: "near" })).toEqual(["do+operate-find", "do+delete-move", "choose+operate-find", "choose+delete-move"]);
  });

  it("leaves out commands the task is not about, and counts one that was used twice once", () => {
    expect(marks(aTry("prompted"), { used: ["undo", "find", "find"] })).toEqual(["do+find"]);
  });

  it("is a missed Do for what the task is about, and for that alone, when it was skipped or shown", () => {
    expect(marks(aTry("unaided", { reached: false }))).toEqual(["do-operate-find"]);
    expect(marks(aTry("unaided", { helped: true }))).toEqual(["do-operate-find"]);
  });

  it("is a missed Choose when a long way round was taken without the command", () => {
    // The others were used at the first try, and that stands.
    expect(marks(aTry("unaided"), { used: ["delete-move"], rating: "long" })).toEqual(["do+delete-move", "choose-operate-find"]);
    // It was used, only not well: neither right nor wrong.
    expect(marks(aTry("unaided"), { rating: "long" })).toEqual(["do+operate-find", "do+delete-move"]);
  });

  it("is Do for the one command that was asked for by name, and nothing else", () => {
    const asked = { asked: "operate-find" };
    expect(marks(aTry("unaided", asked))).toEqual(["do+operate-find"]);
    expect(marks(aTry("prompted", asked))).toEqual(["do+operate-find"]);
    // How long it was does not matter: it was about the command.
    expect(marks(aTry("unaided", asked), { rating: "long" })).toEqual(["do+operate-find"]);
    // Nobody is blamed for what is only a second go.
    expect(marks(aTry("unaided", asked), { used: ["delete-move"], rating: "long" })).toEqual([]);
    expect(marks(aTry("unaided", { ...asked, reached: false }))).toEqual([]);
    expect(marks(aTry("unaided", { ...asked, helped: true }))).toEqual([]);
    expect(marks(aTry("unaided", { ...asked, restarts: 1 }))).toEqual([]);
  });

  it("is nothing against the learner who found another way that is as short", () => {
    expect(marks(aTry("unaided"), { used: [], rating: "near" })).toEqual([]);
    expect(marks(aTry("unaided"), { used: [], rating: "par" })).toEqual([]);
  });

  it("is no Do after starting again, but still a choice", () => {
    expect(marks(aTry("unaided", { restarts: 2 }))).toEqual(["choose+operate-find", "choose+delete-move"]);
  });

  it("is nothing yet when the keys did not work on the second text", () => {
    expect(marks(aTry("unaided", { proved: false }))).toEqual([]);
  });

  it("says nothing about choosing where there was nothing to choose", () => {
    expect(marks(aTry("unaided"), { oneThing: true })).toEqual(["do+operate-find", "do+delete-move"]);
    expect(marks(aTry("unaided"), { used: [], rating: "long", oneThing: true })).toEqual([]);
    expect(marks(aTry("unaided", { reached: false }), { oneThing: true })).toEqual(["do-operate-find"]);
  });

  it("counts a recording that always works once it was played and did so on the second text, too", () => {
    const task: VimTask = { ...TASK, skills: ["macro-recipe", "play"], proof: { start: "a", goal: "b", say: "" } };
    const played = aTry("prompted", { task, events: [command()] });
    // `skillsUsed` cannot know about the second text, so it never names this command.
    expect(marks(played, { used: ["play"] })).toEqual(["do+macro-recipe", "do+play"]);
    expect(marks({ ...played, proved: false }, { used: ["play"] })).toEqual([]);
    expect(marks({ ...played, events: [] }, { used: [] })).toEqual([]);
    expect(marks({ ...played, events: [command({ failed: true }), command({ replayed: true })] }, { used: [] })).toEqual([]);
    expect(marks({ ...played, task: { ...task, proof: undefined } }, { used: ["play"] })).toEqual(["do+play"]);
  });
});
