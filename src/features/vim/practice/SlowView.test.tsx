// @vitest-environment jsdom
import "fake-indexeddb/auto";
import { afterEach, beforeEach, expect, it } from "vitest";
import { VIM_HABITS } from "@/content/vim/habits";
import { VIM_SKILLS } from "@/content/vim/skills";
import { createRng } from "@/engine/rng";
import { makeSlow } from "@/engine/vim/generate";
import { parseKeys } from "@/engine/vim/keys";
import { SlowView } from "./SlowView";
import { keysUsed } from "./summary";
import { TestPage } from "./testPage";

const met = new Set(VIM_SKILLS.map((s) => s.id));
let page: TestPage;
beforeEach(async () => {
  page = await TestPage.fresh();
});
afterEach(() => page.close());

it("promises a shorter way only where there is one, and else says what is better about it", () => {
  for (const { id } of VIM_HABITS) {
    const item = makeSlow(createRng(1), met, id)!;
    page.show(<SlowView item={item} hint="unaided" met={met} onDone={() => {}} onNote={() => {}} onNext={() => {}} />);
    const saves = keysUsed(item.task, parseKeys(item.slow)) - keysUsed(item.task, parseKeys(item.task.best));
    expect(page.text.includes("There is a shorter way."), id).toBe(saves > 0);
    expect(page.text, id).toContain("Can you find it?");
    // Three arrows against three letters.
    if (id === "arrow-keys") expect(page.text).toContain("your hand stays on the letters");
  }
});
