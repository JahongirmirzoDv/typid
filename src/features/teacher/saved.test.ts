import { describe, expect, it } from "vitest";
import { encodeLink } from "@/lib/linkCode";
import { makeAssignment } from "./assignment";
import { SAVED_MAX, addSaved, readSaved, readSavedList } from "./saved";

function codeOf(title: string) {
  const made = makeAssignment({ title, note: "", due: null, units: ["home-fj"], stars: 1 });
  if (!made.ok) throw new Error(made.problem);
  return made.code;
}

describe("the teacher's last assignments", () => {
  it("come back newest first, with the code of their link", () => {
    const list = addSaved(addSaved(undefined, codeOf("Week 1"), 10), codeOf("Week 2"), 20);
    expect(readSavedList(list).map((s) => [s.assignment.title, s.at, s.code])).toEqual([
      ["Week 2", 20, codeOf("Week 2")],
      ["Week 1", 10, codeOf("Week 1")],
    ]);
  });

  it("list the same assignment once, where it was made last", () => {
    const two = addSaved(addSaved(undefined, codeOf("Week 1"), 10), codeOf("Week 2"), 20);
    expect(readSavedList(addSaved(two, codeOf("Week 1"), 30)).map((s) => [s.assignment.title, s.at])).toEqual([
      ["Week 1", 30],
      ["Week 2", 20],
    ]);
  });

  it("are only the last few", () => {
    let list: unknown;
    for (let i = 1; i <= SAVED_MAX + 3; i++) list = addSaved(list, codeOf(`Week ${i}`), i);
    const titles = readSavedList(list).map((s) => s.assignment.title);
    expect(titles).toHaveLength(SAVED_MAX);
    expect(titles[0]).toBe(`Week ${SAVED_MAX + 3}`);
  });

  it("leave out anything stored that is not an assignment", () => {
    const good = { code: codeOf("Week 1"), at: 10 };
    for (const odd of [undefined, null, "text", 5, {}]) expect(readSavedList(odd)).toEqual([]);
    const mixed = [null, { code: 5, at: 1 }, { code: "1.damaged", at: 1 }, { code: encodeLink({ t: "x" }), at: 1 }, { code: codeOf("No time") }, good];
    expect(readSavedList(mixed).map((s) => s.assignment.title)).toEqual(["Week 1"]);
  });
});

describe("the assignment a pupil opened last", () => {
  it("is read back from what was stored, and is nothing when that is damaged", () => {
    expect(readSaved({ code: codeOf("Week 1"), at: 10 })?.assignment.title).toBe("Week 1");
    for (const odd of [undefined, null, "text", { code: "1.damaged", at: 10 }]) expect(readSaved(odd)).toBeNull();
  });
});
