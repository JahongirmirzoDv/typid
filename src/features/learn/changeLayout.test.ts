import "fake-indexeddb/auto";
import { beforeEach, describe, expect, it } from "vitest";
import { newKnowledge } from "@/engine/mastery";
import { DAY_MS } from "@/engine/review";
import { db, getKnowledge, updateKnowledge, wipeData } from "@/store/db";
import { DEFAULT_SETTINGS, useSettings } from "@/store/settings";
import { MOVED_MARKS, changeLayout } from "./changeLayout";

const NOW = Date.UTC(2026, 11, 29, 12);
const LATER = NOW + 14 * DAY_MS;

/** A key that was found often and is not due for two weeks. */
const know = (key: string) =>
  updateKnowledge("qwerty", key, NOW - DAY_MS, () => ({
    ...newKnowledge(key, NOW),
    place: { ...newKnowledge(key, NOW).place, lit: true },
    review: { box: 4, due: LATER, last: NOW - DAY_MS },
  }));
const due = async () => Object.fromEntries((await getKnowledge("qwerty")).map((k) => [k.key, k.review.due]));

beforeEach(async () => {
  await wipeData();
  useSettings.setState({ ...DEFAULT_SETTINGS });
});

describe("changing between US and UK keys", () => {
  it("knows the marks that are on another key", () => {
    // On a UK keyboard " is over the 2, @ over the ', # beside Enter, ~ over the #, and \\ | beside the left Shift.
    expect([...MOVED_MARKS].sort()).toEqual(['"', "#", "@", "\\", "|", "~"].sort());
  });

  it("has the moved marks reviewed at once, and leaves everything else as it is", async () => {
    for (const key of ["@", "#", "e"]) await know(key);
    await changeLayout("qwerty-uk", NOW);
    expect(useSettings.getState().layout).toBe("qwerty-uk");
    // Only marks that were met are asked for: ~ and " have no record and get none.
    expect(await due()).toEqual({ "@": NOW, "#": NOW, e: LATER });
    // The lights stay until the review has asked, so changing back by mistake loses nothing.
    expect((await getKnowledge("qwerty")).every((k) => k.place.lit)).toBe(true);
  });

  it("does the same on the way back, and never puts off a review that is due already", async () => {
    await know("@");
    await updateKnowledge("qwerty", "@", NOW, (k) => ({ ...k, review: { ...k.review, due: NOW - 5 } }));
    useSettings.setState({ layout: "qwerty-uk" });
    await changeLayout("qwerty", NOW);
    expect(await due()).toEqual({ "@": NOW - 5 });
  });

  it("changes no review for any other change of layout", async () => {
    await know("@");
    await changeLayout("dvorak", NOW);
    await changeLayout("qwerty-uk", NOW);
    await changeLayout("qwerty-uk", NOW);
    expect(await due()).toEqual({ "@": LATER });
  });

  it("changes the layout also when the database cannot be read", async () => {
    db().close();
    await expect(changeLayout("qwerty-uk", NOW)).resolves.toBeUndefined();
    expect(useSettings.getState().layout).toBe("qwerty-uk");
    await db().open();
  });
});
