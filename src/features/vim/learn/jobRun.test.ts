import { describe, expect, it } from "vitest";
import { vimUnitSteps } from "@/content/vim/index";
import { jobs } from "@/content/vim/jobs";
import type { VimJob } from "@/content/vim/types";
import { VIM_UNITS } from "@/content/vim/units";
import { parseKeys } from "@/engine/vim/keys";
import { createRng } from "@/engine/rng";
import { JobRun, dearest, notesDone, wayTo } from "./jobRun";

const job: VimJob = {
  id: "job-test",
  title: "",
  language: "text",
  start: "▮tea 3 euro\nmilk 2 euro\nTODO call\nrice 4 euro",
  goal: "tea 5 euro\noat milk 2 euro\nrice 4 euro",
  notes: [
    { say: "Tea is 5.", has: ["tea 5"], gone: ["tea 3"], best: "f3r5", skills: ["replace-char", "find"] },
    { say: "Oat milk.", has: ["oat milk"], best: "jIoat <Esc>", skills: ["insert-line"] },
    { say: "Take the TODO out.", gone: ["TODO"], best: "jdd", skills: ["delete-line"] },
  ],
};

/** Presses the keys, 100 ms apart, and gives the notes that were ticked by each. */
function press(run: JobRun, keys: string) {
  return parseKeys(keys).map((key) => run.press(key).news);
}

describe("ticking the notes of a job", () => {
  it("looks at the text: all that must be there, and nothing that must be gone", () => {
    expect(notesDone(job, "tea 3 euro\nTODO")).toEqual([false, false, false]);
    expect(notesDone(job, "tea 5 euro, tea 3")).toEqual([false, false, true]);
    expect(notesDone(job, job.goal)).toEqual([true, true, true]);
  });

  it("goes in any order, and is done with the last one", () => {
    const run = new JobRun(job);
    expect(press(run, "jjdd").at(-1)).toEqual([2]);
    expect(run.ticked).toEqual([false, false, true]);
    expect(run.done).toBe(false);
    expect(press(run, "ggf3r5").at(-1)).toEqual([0]);
    expect(press(run, "jIoat <Esc>").at(-1)).toEqual([1]);
    expect(run.done).toBe(true);
    // The keys between two ticks belong to the note that was ticked: jjdd, ggf3r5, jIoat <Esc>.
    expect(run.parts.map((p) => [p.notes, p.keys.length])).toEqual([[[2], 4], [[0], 6], [[1], 7]]);
  });

  it("waits until nothing is half typed", () => {
    const run = new JobRun(job);
    // The text is right after the last letter, but the learner is still typing.
    expect(press(run, "jIoat ").flat()).toEqual([]);
    expect(run.ticked[1]).toBe(false);
    expect(press(run, "<Esc>")).toEqual([[1]]);
  });

  it("takes a tick back when the change is undone, and counts the note once", () => {
    const run = new JobRun(job);
    press(run, "jjdd");
    press(run, "u");
    expect(run.ticked[2]).toBe(false);
    expect(press(run, "<C-r>")).toEqual([[2]]);
    expect(run.parts).toHaveLength(1);
  });

  it("is done as well when the text is the goal", () => {
    const strict: VimJob = { ...job, notes: [...job.notes, { say: "Never true.", has: ["nowhere"], best: "x", skills: ["delete-char"] }] };
    const run = new JobRun(strict);
    press(run, "f3r5jIoat <Esc>jdd");
    expect(run.done).toBe(true);
  });

  it("brings the text back when Vim is left", () => {
    const run = new JobRun(job);
    press(run, "f3r5");
    const last = parseKeys(":q!<CR>").map((key) => run.press(key)).at(-1)!;
    expect(last.left).toBe("unsaved");
    expect(run.state.quit).toBeNull();
    expect(run.state.mode).toBe("normal");
    expect(run.ticked).toEqual([true, false, false]);
  });
});

describe("what cost the most keys", () => {
  it("names the notes that took far more than a good answer, the worst first", () => {
    const run = new JobRun(job);
    // Best: f3r5, 4 keys. Taken: 6. That is near: up to max(2, a fifth) over.
    press(run, "llllr5");
    // Best: jI, "oat " and Esc, 7. Taken: j, four l, four h, 0, i, "oat " and Esc, 16.
    press(run, "jllllhhhh0ioat <Esc>");
    press(run, "jdd");
    const { list, keys, par } = dearest(run);
    expect(list.map((d) => d.note)).toEqual([1]);
    expect(list[0]).toMatchObject({ keys: 16, par: 7 });
    expect([keys, par]).toEqual([25, 14]);
  });
});

describe("showing the keys for a note", () => {
  it("gives the good answer where it works from here, and else the way to its place first", () => {
    const run = new JobRun(job);
    expect(wayTo(run, 0)).toBe("f3r5");
    // The third answer starts on the second line.
    press(run, wayTo(run, 2)!);
    expect(run.ticked).toEqual([false, false, true]);
    press(run, "Giab");
    // In the middle of a word that is being typed.
    press(run, wayTo(run, 0)!);
    expect(run.ticked[0]).toBe(true);
  });

  it("finds a way for every note of every job in any order, or needs one above it first", () => {
    const all = [...jobs, ...VIM_UNITS.flatMap((u) => vimUnitSteps(u.id)!.steps).flatMap((s) => (s.kind === "job" ? [s.job] : []))];
    expect(all.length).toBeGreaterThan(4);
    let without = 0;
    for (const one of all) {
      const inOrder = one.notes.map((_, i) => i);
      for (const order of [inOrder, inOrder.toReversed(), createRng("a").shuffle(inOrder), createRng("b").shuffle(inOrder)]) {
        const run = new JobRun(one);
        const take = (i: number) => {
          const way = wayTo(run, i);
          if (way !== null) press(run, way);
          return way !== null;
        };
        const later = order.filter((i) => {
          if (run.ticked[i] || take(i)) return false;
          expect(run.ticked.slice(0, i), `${one.id} ${i} in ${order}`).toContain(false);
          return true;
        });
        without += later.length;
        for (const i of later) expect(take(i), `${one.id} ${i} at the end of ${order}`).toBe(true);
        expect(run.done, `${one.id} in ${order}`).toBe(true);
      }
    }
    expect(without).toBeLessThan(5);
  });
});

describe("going on after the page was closed", () => {
  it("has the text, the cursor, the ticks and the keys as they were", () => {
    const first = new JobRun(job);
    press(first, "jjdd");
    press(first, "ggll");
    const from = JSON.parse(JSON.stringify(first.soFar)) as typeof first.soFar;
    // jjdd: 4 keys, where jdd would do. ggll: 4 keys that no note has yet.
    expect(from).toEqual({ text: "te▮a 3 euro\nmilk 2 euro\nrice 4 euro", done: [{ notes: [2], keys: 4, par: 3, rating: "near" }], keys: 4 });

    const run = new JobRun(job, from);
    expect(run.state.cursor).toEqual(first.state.cursor);
    expect(run.ticked).toEqual([false, false, true]);
    expect(run.count).toBe(1);
    press(run, "f3r5");
    press(run, "jIoat <Esc>");
    expect(run.done).toBe(true);
    // 4 for the first, 4 + 4 for the second, 7 for the third. Ours: 3 + 4 + 7.
    expect(dearest(run)).toMatchObject({ list: [{ note: 0, keys: 8, par: 4 }], keys: 19, par: 14 });
    // Nothing is left over for the next time.
    expect(run.soFar.keys).toBe(0);
  });

  it("keeps the text from before a word that is half typed", () => {
    const run = new JobRun(job);
    press(run, "f3r5");
    press(run, "jIoa");
    // Only the j was over.
    expect(run.soFar).toMatchObject({ text: "tea 5 euro\nmilk▮ 2 euro\nTODO call\nrice 4 euro", keys: 1 });
  });

  it("does not count a note again that was undone before", () => {
    const first = new JobRun(job);
    press(first, "jjddu");
    const run = new JobRun(job, first.soFar);
    expect(run.ticked[2]).toBe(false);
    press(run, "dd");
    expect([run.ticked[2], run.count, run.parts.length]).toEqual([true, 1, 0]);
  });
});
