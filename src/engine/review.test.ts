import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  DAY_MS,
  REVIEW_INTERVALS_DAYS,
  applyReview,
  dayKey,
  dueFirst,
  isDue,
  newReview,
  type ReviewItem,
} from "./review";

// Reviews go by the learner's calendar. Here every day has 24 hours, wherever the tests run.
beforeEach(() => void vi.stubEnv("TZ", "UTC"));
afterEach(() => void vi.unstubAllEnvs());

/** An arbitrary starting instant; no rule depends on its value. */
const T0 = 1_000_000;
/** `n` days after T0. One day is 24 * 60 * 60 * 1000 = 86 400 000 ms. */
const day = (n: number): number => T0 + n * 86_400_000;

describe("constants", () => {
  it("reviews after 1, 2, 4, 7, 14 and 30 days", () => {
    expect(REVIEW_INTERVALS_DAYS).toEqual([1, 2, 4, 7, 14, 30]);
  });

  it("counts a day as 86 400 000 ms", () => {
    // 24 h * 60 min * 60 s * 1000 ms
    expect(DAY_MS).toBe(86_400_000);
  });
});

describe("dayKey", () => {
  it("names the UTC calendar day by default", () => {
    expect(dayKey(0)).toBe("1970-01-01");
    // The last millisecond of the first day, then the first of the second.
    expect(dayKey(86_399_999)).toBe("1970-01-01");
    expect(dayKey(86_400_000)).toBe("1970-01-02");
  });

  it("pads the month and the day to two digits", () => {
    expect(dayKey(Date.UTC(2026, 2, 1, 12, 0))).toBe("2026-03-01");
  });

  it("shifts forward for a timezone ahead of UTC", () => {
    // 20:00 UTC on 1 March is 03:00 on 2 March in UTC+7 (offset +420 minutes).
    expect(dayKey(Date.UTC(2026, 2, 1, 20, 0), 420)).toBe("2026-03-02");
    // 16:59 UTC is 23:59 the same day there: one minute before the day turns.
    expect(dayKey(Date.UTC(2026, 2, 1, 16, 59), 420)).toBe("2026-03-01");
  });

  it("shifts back for a timezone behind UTC", () => {
    // 03:00 UTC on 1 March is 22:00 on 28 February in UTC-5 (offset -300 minutes).
    expect(dayKey(Date.UTC(2026, 2, 1, 3, 0), -300)).toBe("2026-02-28");
    // One minute before the epoch is still 1969.
    expect(dayKey(0, -1)).toBe("1969-12-31");
  });

  it("knows leap days", () => {
    // 2028 is a leap year: the day after 28 February is the 29th.
    expect(dayKey(Date.UTC(2028, 1, 28, 23, 0), 60)).toBe("2028-02-29");
  });
});

describe("newReview", () => {
  it("is first due a day after the key is met, in box 0, never reviewed", () => {
    const item = newReview(T0);
    // One day after T0: 1 000 000 + 86 400 000 = 87 400 000.
    expect(item).toEqual({ box: 0, due: 87_400_000, last: null });
  });

  it("is not due on the day the key is met", () => {
    const item = newReview(T0);
    expect(isDue(item, T0)).toBe(false);
    // The last millisecond before the day is up, then the day itself.
    expect(isDue(item, day(1) - 1)).toBe(false);
    expect(isDue(item, day(1))).toBe(true);
  });

  it("waits the first interval of the schedule", () => {
    expect(newReview(T0).due - T0).toBe(REVIEW_INTERVALS_DAYS[0] * DAY_MS);
  });
});

describe("applyReview", () => {
  it("schedules a correct answer one day out and moves up a box", () => {
    // Box 0 waits REVIEW_INTERVALS_DAYS[0] = 1 day: T0 + 86 400 000.
    expect(applyReview(newReview(T0), true, T0)).toEqual({ box: 1, due: 1_000_000 + 86_400_000, last: T0 });
  });

  it("walks through every box when each review is answered on its due date", () => {
    // Answered at day 0, then on each due date. The next due date is the answer
    // day plus the interval of the box the item was in:
    //   0+1 = 1, 1+2 = 3, 3+4 = 7, 7+7 = 14, 14+14 = 28, 28+30 = 58, 58+30 = 88.
    const dueDays = [1, 3, 7, 14, 28, 58, 88];
    // Boxes after each answer: up one each time, staying on the last (index 5).
    const boxes = [1, 2, 3, 4, 5, 5, 5];

    let item = newReview(T0);
    let now = T0;
    for (let i = 0; i < dueDays.length; i++) {
      item = applyReview(item, true, now);
      expect(item).toEqual({ box: boxes[i], due: day(dueDays[i]), last: now });
      now = item.due;
    }
  });

  it("counts the interval from the answer, not from the old due date", () => {
    // In box 1 (2 days), due on day 1 but answered late on day 5: 5 + 2 = day 7.
    const late = applyReview({ box: 1, due: day(1), last: T0 }, true, day(5));
    expect(late).toEqual({ box: 2, due: day(7), last: day(5) });
  });

  it("sends a miss back to box 0, due again at once", () => {
    const missed = applyReview({ box: 4, due: day(14), last: day(7) }, false, day(14));
    expect(missed).toEqual({ box: 0, due: day(14), last: day(14) });
    // It comes back in the same session.
    expect(isDue(missed, day(14))).toBe(true);
  });

  it("makes a missed key due at once even when it was only met today", () => {
    // Met at T0 and not due until day 1, then missed five seconds later.
    const missed = applyReview(newReview(T0), false, T0 + 5_000);
    expect(missed).toEqual({ box: 0, due: T0 + 5_000, last: T0 + 5_000 });
    expect(isDue(missed, T0 + 5_000)).toBe(true);
  });

  it("starts the 1, 2, 4… day gaps at the first right answer, whenever that comes", () => {
    // Met on day 0 and never answered: first due on day 1. Answered right on
    // each due date, the gaps are 1, 2, 4, 7, 14 and 30 days:
    //   1+1 = 2, 2+2 = 4, 4+4 = 8, 8+7 = 15, 15+14 = 29, 29+30 = 59.
    const dueDays = [2, 4, 8, 15, 29, 59];
    let item = newReview(T0);
    expect(item.due).toBe(day(1));
    for (const due of dueDays) {
      item = applyReview(item, true, item.due);
      expect(item.due).toBe(day(due));
    }
  });

  it("starts again at one day after a miss is put right", () => {
    const missed = applyReview({ box: 4, due: day(14), last: day(7) }, false, day(14));
    // Box 0 again: 14 + 1 = day 15.
    expect(applyReview(missed, true, day(14))).toEqual({ box: 1, due: day(15), last: day(14) });
  });

  it("treats a box outside the list as the nearest real box", () => {
    // Box 99 acts as the last box (30 days); box -3 acts as box 0 (1 day).
    expect(applyReview({ box: 99, due: T0, last: null }, true, T0)).toEqual({ box: 5, due: day(30), last: T0 });
    expect(applyReview({ box: -3, due: T0, last: null }, true, T0)).toEqual({ box: 1, due: day(1), last: T0 });
  });

  it("returns a new item and leaves the input untouched", () => {
    const item: ReviewItem = Object.freeze({ box: 2, due: day(3), last: day(1) });
    const right = applyReview(item, true, day(3));
    const wrong = applyReview(item, false, day(3));
    expect(right).not.toBe(item);
    expect(wrong).not.toBe(item);
    expect(item).toEqual({ box: 2, due: day(3), last: day(1) });
  });
});

describe("when the clock changes", () => {
  const HOUR = 3_600_000;
  /** An instant by the clock on the wall. `month` counts from 1. */
  const at = (month: number, date: number, hours: number, minutes = 0) => new Date(2026, month - 1, date, hours, minutes).getTime();

  it("goes by days and not by 24 hours, to summer time and back", () => {
    // Berlin: at 2:00 on 29 March it is 3:00 at once, at 3:00 on 25 October it is 2:00 again.
    vi.stubEnv("TZ", "Europe/Berlin");
    // The night has 23 hours, then 25: the hours between the two say that the zone is really set.
    expect(at(3, 29, 23, 30) - at(3, 28, 23, 30)).toBe(23 * HOUR);
    expect(at(10, 26, 0, 30) - at(10, 25, 0, 30)).toBe(25 * HOUR);

    // Met late on Saturday: due on Sunday, not at half past midnight on Monday.
    expect(newReview(at(3, 28, 23, 30)).due).toBe(at(3, 29, 23, 30));
    // Met just after midnight on Sunday: due on Monday, not late on the same Sunday.
    expect(newReview(at(10, 25, 0, 30)).due).toBe(at(10, 26, 0, 30));
  });

  it("does so for every wait that has the change in it", () => {
    vi.stubEnv("TZ", "Europe/Berlin");
    // From 20 March: 1, 2, 4 and 7 days end before the change, 14 and 30 days after it: 20 + 14 = 34 - 31 = 3 April, 20 + 30 = 50 - 31 = 19 April.
    const dates = [at(3, 21, 23, 30), at(3, 22, 23, 30), at(3, 24, 23, 30), at(3, 27, 23, 30), at(4, 3, 23, 30), at(4, 19, 23, 30)];
    for (const [box, due] of dates.entries()) expect(applyReview({ box, due: 0, last: null }, true, at(3, 20, 23, 30)).due).toBe(due);
  });

  it("stays on the right day where the time of day is left out by the change", () => {
    vi.stubEnv("TZ", "Europe/Berlin");
    // There is no 2:30 on 29 March: it is 3:30.
    expect(newReview(at(3, 28, 2, 30)).due).toBe(at(3, 29, 3, 30));
    // Santiago changes at midnight: 6 September begins at 1:00.
    vi.stubEnv("TZ", "America/Santiago");
    expect(newReview(at(9, 5, 0, 30)).due).toBe(at(9, 6, 1, 30));
    expect(new Date(newReview(at(9, 5, 0, 30)).due).getDate()).toBe(6);
  });
});

describe("isDue", () => {
  it("is due at and after its due time, not before", () => {
    const item: ReviewItem = { box: 1, due: day(1), last: T0 };
    expect(isDue(item, day(1) - 1)).toBe(false);
    expect(isDue(item, day(1))).toBe(true);
    expect(isDue(item, day(9))).toBe(true);
  });
});

describe("dueFirst", () => {
  const card = (id: string, due: number) => ({ id, review: { box: 0, due, last: null } as ReviewItem });

  it("returns only the due items, most overdue first", () => {
    const cards = [
      card("a", day(3)), // not due on day 2
      card("b", day(1)), // 1 day overdue
      card("c", day(-2)), // 4 days overdue
      card("d", day(2)), // due exactly now
    ];
    const ids = dueFirst(cards, (c) => c.review, day(2)).map((c) => c.id);
    expect(ids).toEqual(["c", "b", "d"]);
  });

  it("keeps the given order for items due at the same time", () => {
    const cards = [card("x", day(1)), card("y", day(0)), card("z", day(1))];
    expect(dueFirst(cards, (c) => c.review, day(5)).map((c) => c.id)).toEqual(["y", "x", "z"]);
  });

  it("returns an empty list when nothing is due", () => {
    expect(dueFirst([card("a", day(3))], (c) => c.review, day(2))).toEqual([]);
  });

  it("leaves the input list untouched", () => {
    const cards = Object.freeze([card("a", day(2)), card("b", day(1))]);
    const out = dueFirst(cards, (c) => c.review, day(2));
    expect(out.map((c) => c.id)).toEqual(["b", "a"]);
    expect(cards.map((c) => c.id)).toEqual(["a", "b"]);
  });
});
