import { describe, expect, it } from "vitest";
import { moveFor } from "./inSight";

describe("moveFor", () => {
  it("leaves the page alone when the box is in sight", () => {
    expect(moveFor({ top: 360, bottom: 620 }, 800)).toBe(0);
  });
  it("moves by what is missing under the box", () => {
    // 832 + 16 of space - 800 = 48
    expect(moveFor({ top: 360, bottom: 832 }, 800)).toBe(48);
  });
  it("keeps the first line of the task on the screen", () => {
    // 1200 + 16 - 800 = 416 are missing, but the task is only 200 down: 200 - 16 = 184
    expect(moveFor({ top: 200, bottom: 1200 }, 800)).toBe(184);
  });
  it("shows the cursor, and then the ring, where the whole box does not fit", () => {
    const area = { top: 200, bottom: 1200 };
    // The page would move by 184. The cursor is then at 676 to 700 of 800: in sight.
    expect(moveFor(area, 800, [{ top: 860, bottom: 884 }])).toBe(184);
    // A cursor at 1000 to 1024 would be at 816: 1024 + 16 - 800 = 240.
    expect(moveFor(area, 800, [{ top: 1000, bottom: 1024 }])).toBe(240);
    // The status line lies over the last 90 px: 240 + 90 = 330.
    expect(moveFor(area, 800, [{ top: 1000, bottom: 1024 }], 90)).toBe(330);
    // The ring is above the window then, and comes last: 230 - 16 = 214.
    expect(moveFor(area, 800, [{ top: 1000, bottom: 1024 }, { top: 230, bottom: 254 }], 90)).toBe(214);
  });
  it("goes back up to a task that begins above the window", () => {
    expect(moveFor({ top: -120, bottom: 300 }, 800)).toBe(-136);
  });
});
