import { describe, expect, it } from "vitest";
import { moveFor } from "./inSight";

/** The task begins at 200. Its text and the keys to press end at `see`, and its last button at `end`. */
const area = (see: number, end = see, title = 200) => ({ top: 200, see, end, title });

describe("moveFor", () => {
  it("leaves the page alone when the task is in sight", () => {
    expect(moveFor(area(600, 700), 800)).toBe(0);
  });
  it("moves by what is missing under the task", () => {
    // 832 + 16 of space - 800 = 48
    expect(moveFor(area(600, 832), 800)).toBe(48);
  });
  it("keeps the first line of the task on the screen", () => {
    // 1200 + 16 - 800 = 416 are missing, but the task is only 200 down: 200 - 16 = 184
    expect(moveFor(area(1200), 800)).toBe(184);
  });
  it("hides the title of the step for the text and the keys, and not for the buttons", () => {
    // The title is 150 down: 150 - 16 = 134.
    expect(moveFor(area(600, 1200, 150), 800)).toBe(134);
    expect(moveFor(area(950, 1200, 150), 800)).toBe(166);
  });
  it("goes back up to a task that begins above the window", () => {
    expect(moveFor({ top: -120, see: 300, end: 300, title: -160 }, 800)).toBe(-136);
  });
  it("shows the cursor, and then the ring, where the whole task does not fit", () => {
    // The page would move by 184. The cursor is then at 676 to 700 of 800: in sight.
    expect(moveFor(area(1200), 800, [{ top: 860, bottom: 884 }])).toBe(184);
    // A cursor at 1000 to 1024 would be at 816: 1024 + 16 - 800 = 240.
    expect(moveFor(area(1200), 800, [{ top: 1000, bottom: 1024 }])).toBe(240);
    // The status line lies over the last 90 px: 240 + 90 = 330.
    expect(moveFor(area(1200), 800, [{ top: 1000, bottom: 1024 }], 90)).toBe(330);
    // The ring is above the window then, and comes last: 230 - 16 = 214.
    expect(moveFor(area(1200), 800, [{ top: 1000, bottom: 1024 }, { top: 230, bottom: 254 }], 90)).toBe(214);
  });
});
