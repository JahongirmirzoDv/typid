import { describe, expect, it } from "vitest";
import { loadPool } from "@/content/vim/pool";
import { VIM_SKILLS } from "@/content/vim/skills";
import { VIM_UNITS } from "@/content/vim/units";
import { DAY_MS } from "@/engine/review";
import { createRng } from "@/engine/rng";
import { newVimKnowledge } from "@/engine/vimSkill";
import type { VimHabitNote } from "../notes";
import type { VimModeId } from "./catalog";
import { buildRound, itemKey, type RoundInput, type RoundItem } from "./round";
import { loadPools } from "./session";
import { stagesFor } from "./wants";

const NOON = new Date(2026, 11, 28, 12).getTime();
const EVERYTHING = VIM_SKILLS.map((s) => s.id);
const STAGE_2 = VIM_UNITS.filter((u) => u.stage === "start" || u.stage === "move").flatMap((u) => u.teaches);
const LEARNERS = [
  { name: "after stage 2", met: STAGE_2 },
  { name: "who knows all", met: EVERYTHING },
];

const notesOf = (met: readonly string[], habits: Record<string, VimHabitNote> = {}): RoundInput["notes"] => ({
  skills: Object.fromEntries(met.map((id) => [id, { ...newVimKnowledge(id, NOON - DAY_MS), review: { box: 1, due: NOON + 3 * DAY_MS, last: null } }])),
  habits,
  bests: {},
  daily: {},
  placed: [],
});
const input = async (mode: VimModeId, met: readonly string[], over: Partial<RoundInput> = {}): Promise<RoundInput> => ({
  pools: await loadPools(stagesFor(mode, new Set(met))),
  notes: notesOf(met),
  due: [],
  seen: new Set(),
  now: NOON,
  rng: createRng(1),
  ...over,
});

it("leaves the questions about one unit to the checks of that unit", async () => {
  const about = (await loadPool("master")).questions.filter((q) => q.about);
  expect(about.length).toBeGreaterThan(5);
  // Practice asks whoever has met the commands, and most of them have not read the cards of that unit.
  const { questions } = await loadPools(["master"]);
  expect(questions.length).toBeGreaterThan(5);
  expect(questions.filter((q) => q.about)).toEqual([]);
});

/** What the learner reads as the request. In "What does it do?" that is the keys. */
function requestOf(item: RoundItem): string {
  switch (item.kind) {
    case "task":
      return item.task.say;
    case "slow":
      return item.item.task.say;
    case "say":
      return item.item.say;
    case "predict":
      return item.item.keys;
    case "question":
      return item.question.ask + (item.question.text ?? "");
  }
}

describe("a round", () => {
  it.each(LEARNERS)("asks for nothing twice, for a learner $name", async ({ met }) => {
    for (const mode of ["say", "predict", "slow"] as const) {
      const from = await input(mode, met);
      for (let seed = 0; seed < 30; seed++) {
        const asked = buildRound(mode, { ...from, rng: createRng(seed) }).map(requestOf);
        expect(asked).toHaveLength(10);
        expect(asked.filter((x, i) => asked.indexOf(x) !== i), `${mode} ${seed}`).toEqual([]);
      }
    }
  }, 60_000);

  it("asks for nothing twice when one slow way is the learner's own", async () => {
    const own: VimHabitNote = { id: "end-then-append", n: 9, fixed: 0, last: NOON };
    const from = await input("slow", EVERYTHING, { notes: notesOf(EVERYTHING, { "end-then-append": own }) });
    let trained = 0;
    for (let seed = 0; seed < 30; seed++) {
      const round = buildRound("slow", { ...from, rng: createRng(seed) });
      expect(new Set(round.map(requestOf)).size, `${seed}`).toBe(10);
      trained += round.filter((i) => i.kind === "slow" && i.item.habit === "end-then-append").length;
    }
    // 9 times seen, so its weight is 13 and that of each other way 1: about a third of the round is for it.
    expect(trained / 30).toBeGreaterThan(2.5);
  }, 60_000);

  it("asks for nothing twice in slow ways after the first stage, where few of them can be shown", async () => {
    const from = await input("slow", VIM_UNITS.filter((u) => u.stage === "start").flatMap((u) => u.teaches));
    for (let seed = 0; seed < 30; seed++) {
      const asked = buildRound("slow", { ...from, rng: createRng(seed) }).map(requestOf);
      expect(asked, `${seed}`).toHaveLength(10);
      expect(new Set(asked).size, `${seed}`).toBe(10);
    }
  }, 60_000);

  it("asks for a little more than was met rather than for the same three things all the time", async () => {
    for (const mode of ["say", "predict", "slow"] as const) {
      for (const units of [1, 2, 3]) {
        const from = await input(mode, VIM_UNITS.slice(0, units).flatMap((u) => u.teaches));
        const asked = buildRound(mode, { ...from, rng: createRng(units) }).map(requestOf);
        expect(asked).toHaveLength(10);
        expect(new Set(asked).size, `${mode} after ${units}`).toBeGreaterThanOrEqual(5);
      }
    }
  }, 60_000);

  it("fills up with the same request on another text when there is no other left", async () => {
    // The commands of three units say only a few different things.
    const round = buildRound("say", await input("say", VIM_UNITS.slice(0, 3).flatMap((u) => u.teaches)));
    expect(round).toHaveLength(10);
    const asked = new Set(round.map(requestOf));
    expect(asked.size).toBeLessThan(10);
    expect(new Set(round.map(itemKey)).size).toBe(10);
  });

  it("is the same at any hour of a day when a command falls due this evening", async () => {
    const at = (hour: number) => new Date(2026, 11, 28, hour).getTime();
    const { skills, ...rest } = notesOf(STAGE_2);
    const tonight = Object.fromEntries(["dot", "word-forward", "change-word"].map((id) => [id, { ...skills[id], review: { box: 1, due: at(20), last: null } }]));
    const notes = { ...rest, skills: { ...skills, ...tonight } };
    const from = await input("edit", STAGE_2, { notes });
    for (let seed = 0; seed < 10; seed++) {
      const [morning, evening] = [at(7), at(21)].map((now) => buildRound("edit", { ...from, now, rng: createRng(seed) }).map(itemKey));
      expect(morning, `${seed}`).toEqual(evening);
    }
  }, 60_000);
});
