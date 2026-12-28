import { describe, expect, it } from "vitest";
import { WRITING_TASKS } from "./writing-tasks";

describe("the tasks for writing your own words", () => {
  it("has about forty, each once", () => {
    expect(WRITING_TASKS.length).toBeGreaterThanOrEqual(38);
    expect(WRITING_TASKS.length).toBeLessThanOrEqual(48);
    expect(new Set(WRITING_TASKS.map((t) => t.toLowerCase())).size).toBe(WRITING_TASKS.length);
  });

  it("gives one short sentence to read, that says what to write", () => {
    for (const task of WRITING_TASKS) {
      expect(task, task).toMatch(/^[A-Z][A-Za-z ,'-]+\.$/);
      expect(task.length, task).toBeLessThanOrEqual(90);
    }
  });

  it("asks for nothing private", () => {
    // Who and where somebody is, how old, how they are, what they earn or believe, and what is secret.
    const PRIVATE =
      /\b(names?|surname|address|phone|email|password|code|birthday|age|old are|live|school|teacher|family|mother|father|parents|sister|brother|boyfriend|girlfriend|health|ill|sick|doctor|medicine|weight|body|money|salary|earn|god|religion|vote|secrets?|diary)\b/i;
    for (const task of WRITING_TASKS) expect(task, task).not.toMatch(PRIVATE);
  });
});
