"use client";

/** Reads what is stored about a learner's Vim. Apart from `store.ts`, so that a page that only shows it does not load the code that saves results. */
import { create } from "zustand";
import { readVimKnowledge, type VimKnowledge } from "@/engine/vimSkill";
import { db } from "@/store/db";
import { BEST_NOTE, DAILY_NOTE, HABIT_NOTE, PLACED_NOTE, SKILL_NOTE, VIM_NOTES, readVimBest, readVimDaily, readVimHabit, readVimPlaced, type VimBest, type VimDaily, type VimHabitNote } from "./notes";

export interface VimNotes {
  /** By command. A command that is here has been met. */
  skills: Readonly<Record<string, VimKnowledge>>;
  /** By habit: the slow ways that were seen. */
  habits: Readonly<Record<string, VimHabitNote>>;
  /** By golf hole or job. */
  bests: Readonly<Record<string, VimBest>>;
  daily: VimDaily;
  /** Stages the placement found known. */
  placed: readonly string[];
}

export const NO_NOTES: VimNotes = { skills: {}, habits: {}, bests: {}, daily: {}, placed: [] };

/** Goes up with every note written here, so that a page that shows them reads them again. */
export const useVimWrites = create<{ count: number }>(() => ({ count: 0 }));

/** Every note of the Vim course. One that is damaged is left out, as if it had never been written. */
export async function readVim(): Promise<VimNotes> {
  const skills: Record<string, VimKnowledge> = {};
  const habits: Record<string, VimHabitNote> = {};
  const bests: Record<string, VimBest> = {};
  let daily: VimDaily = {};
  let placed: readonly string[] = [];
  for (const { key, value } of await db().kv.where("key").startsWith(VIM_NOTES).toArray()) {
    if (key.startsWith(SKILL_NOTE)) {
      const note = readVimKnowledge(value);
      if (note && key === SKILL_NOTE + note.id) skills[note.id] = note;
    } else if (key.startsWith(HABIT_NOTE)) {
      const note = readVimHabit(value);
      if (note && key === HABIT_NOTE + note.id) habits[note.id] = note;
    } else if (key.startsWith(BEST_NOTE)) {
      const note = readVimBest(value);
      if (note) bests[key.slice(BEST_NOTE.length)] = note;
    } else if (key === DAILY_NOTE) {
      daily = readVimDaily(value);
    } else if (key === PLACED_NOTE) {
      placed = readVimPlaced(value)?.stages ?? [];
    }
  }
  return { skills, habits, bests, daily, placed };
}
