import { describe, expect, it } from "vitest";
import { vimUnitSteps } from "@/content/vim/index";
import { vimSkill } from "@/content/vim/skills";
import { VIM_UNITS } from "@/content/vim/units";
import { run } from "@/engine/vim/index";
import { parseKeys } from "@/engine/vim/keys";
import { Drill, drillStart } from "./drill";

const lines = (d: Drill) => d.state.lines.join("\n");
/** Presses the keys and gives what came of each. */
const press = (d: Drill, keys: string) => parseKeys(keys).map((key) => d.press(key).what);

describe("the text of a finger drill", () => {
  const drilled = VIM_UNITS.flatMap((u) => vimUnitSteps(u.id)!.steps).flatMap((s) => (s.kind === "fingers" ? s.skills : []));

  it("is small, and every command of every drill in the course works on it and can be seen", () => {
    for (const id of new Set(drilled)) {
      const start = drillStart(id);
      const { state, events } = run(start, vimSkill(id)!.sample);
      const failed = events.filter((e) => e.type === "command" && e.failed);
      expect(failed, id).toEqual([]);
      // Half a command dropped: only the waiting keys in the corner come and go.
      if (id === "cancel") continue;
      expect(events.length, id).toBeGreaterThan(0);
      const moved = events.some((e) => e.type === "command" && (e.changed || e.from.line !== e.to.line || e.from.col !== e.to.col));
      const seen = moved || state.mode !== start.mode || state.message !== "" || state.output.length > 0 || state.top !== start.top || Object.keys(state.registers).length > 0;
      expect(seen, id).toBe(true);
      expect(start.options.height, id).toBeLessThanOrEqual(7);
    }
  });
});

describe("the drill of the command that lists the slots", () => {
  it("has something to list", () => {
    const { state } = run(drillStart("show-registers"), vimSkill("show-registers")!.sample);
    expect(state.output.length).toBeGreaterThan(1);
    expect(state.output.join("\n")).toContain("one two three");
  });
});

describe("Drill", () => {
  it("counts whole movements, and puts the text back with the key that begins the next one", () => {
    const d = new Drill(["change-word"], 2);
    const text = lines(d);
    expect(d.next).toBe("c");
    expect(press(d, "ciwx")).toEqual(["key", "key", "key", "key"]);
    expect(d.next).toBe("<Esc>");
    expect(d.press("<Esc>").what).toBe("again");
    expect(d.count).toBe(1);
    // What came of it stays to be seen.
    expect(lines(d)).not.toBe(text);
    expect(d.next).toBe("c");
    d.press("c");
    expect(lines(d)).toBe(text);
    expect(d.state.pending).toBe("c");
    expect(press(d, "iwx<Esc>").at(-1)).toBe("end");
    expect(d.count).toBe(2);
    expect(d.next).toBeNull();
  });

  it("puts the text back when it is told to, too", () => {
    const d = new Drill(["delete-line"], 3);
    const text = lines(d);
    press(d, "dd");
    expect(lines(d)).not.toBe(text);
    d.putBack();
    expect(lines(d)).toBe(text);
    // In the middle of a movement nothing is taken away.
    d.press("d");
    d.putBack();
    expect(d.state.pending).toBe("d");
  });

  it("does nothing with a wrong key, and waits for the right one", () => {
    const d = new Drill(["change-word"], 1);
    press(d, "ci");
    const wrong = d.press("e");
    expect(wrong.what).toBe("wrong");
    expect(d.state.pending).toBe("ci");
    expect(d.next).toBe("w");
    expect(press(d, "wx<Esc>").at(-1)).toBe("end");
  });

  it("takes one command after the other, each with its own text", () => {
    const d = new Drill(["delete-char", "delete-line"], 1);
    expect(d.part).toBe(0);
    expect(d.press("x").what).toBe("part");
    expect(d.part).toBe(1);
    expect(d.count).toBe(0);
    expect(d.keys).toEqual(["d", "d"]);
    expect(press(d, "dd")).toEqual(["key", "end"]);
  });

  it("starts from the beginning when it is asked to", () => {
    const d = new Drill(["delete-char", "delete-line"], 1);
    press(d, "xdd");
    d.restart();
    expect([d.part, d.count, d.next]).toEqual([0, 0, "x"]);
  });
});
