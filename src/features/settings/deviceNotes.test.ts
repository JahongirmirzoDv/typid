// @vitest-environment jsdom
import { beforeEach, describe, expect, it } from "vitest";
import { forgetDeviceNotes, noteOpened, noteReminderClosed, openedAssignments, reminderClosedAt } from "./deviceNotes";
import { forgetLearner } from "./openWork";

beforeEach(forgetDeviceNotes);

describe("the notes of this browser", () => {
  it("remember the assignments that were opened, the latest first and each once", () => {
    expect(openedAssignments()).toEqual([]);
    for (const id of ["a", "b", "a"]) noteOpened(id);
    expect(openedAssignments()).toEqual(["a", "b"]);
  });

  it("keep the last thirty assignments", () => {
    for (let i = 1; i <= 31; i++) noteOpened(`a${i}`);
    const ids = openedAssignments();
    expect(ids).toHaveLength(30);
    expect([ids[0], ids[29]]).toEqual(["a31", "a2"]);
  });

  it("take what is damaged for nothing", () => {
    for (const bad of ["{", "7", '{"a":1}', "[1,null]"]) {
      localStorage.setItem("typid.assignments-opened", bad);
      expect(openedAssignments()).toEqual([]);
    }
    localStorage.setItem("typid.reminder-closed", "soon");
    expect(reminderClosedAt()).toBeNull();
  });

  it("go with the learner who left them", () => {
    noteOpened("a");
    noteReminderClosed(5);
    expect(reminderClosedAt()).toBe(5);
    forgetLearner();
    expect(openedAssignments()).toEqual([]);
    expect(reminderClosedAt()).toBeNull();
  });
});
