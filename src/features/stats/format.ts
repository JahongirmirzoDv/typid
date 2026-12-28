/**
 * How the stats page writes times, dates and names. Pure: dates take an
 * optional time zone so tests do not depend on where they run.
 */
import { unitMeta } from "@/content/curriculum";
import { vimUnit } from "@/content/vim/units";
import { gameBySlug } from "@/features/games/catalog";
import { getExercise } from "@/features/recall/exercises";
import { vimModeOfRun } from "@/features/vim/practice/catalog";
import type { RunKind } from "@/store/db";
import { dayNumber } from "./days";

/** "3 tests", "1 test". */
export function plural(n: number, one: string, many = `${one}s`): string {
  return `${n} ${n === 1 ? one : many}`;
}

/** A 0-100 value as a whole percentage, rounded down so 94.9% never reads as 95%. */
export function percent(value: number): string {
  return `${Math.floor(value + 1e-9)}%`;
}

/** Total practice time: "42m", "3h 05m". */
export function formatTotalTime(ms: number): string {
  const minutes = Math.max(0, Math.floor(ms / 60_000));
  if (minutes < 60) return `${minutes}m`;
  return `${Math.floor(minutes / 60)}h ${String(minutes % 60).padStart(2, "0")}m`;
}

/** Practice time on one day: "0 min", "under 1 min", "12 min". */
export function formatMinutes(ms: number): string {
  if (!(ms > 0)) return "0 min";
  if (ms < 60_000) return "under 1 min";
  return `${Math.round(ms / 60_000)} min`;
}

function dateParts(at: number, options: Intl.DateTimeFormatOptions, timeZone?: string): string {
  return new Intl.DateTimeFormat("en-GB", { ...options, timeZone }).format(new Date(at));
}

/** "5 Jan 2026", in the learner's own time zone unless one is given. */
export function formatDate(at: number, timeZone?: string): string {
  return dateParts(at, { day: "numeric", month: "short", year: "numeric" }, timeZone);
}

/** "5 Jan". */
export function formatShortDate(at: number, timeZone?: string): string {
  return dateParts(at, { day: "numeric", month: "short" }, timeZone);
}

/** "09:07", on the 24-hour clock. */
export function formatTime(at: number, timeZone?: string): string {
  return dateParts(at, { hour: "2-digit", minute: "2-digit", hourCycle: "h23" }, timeZone);
}

/** "5 Jan 2026, 09:07". */
export function formatDateTime(at: number, timeZone?: string): string {
  return `${formatDate(at, timeZone)}, ${formatTime(at, timeZone)}`;
}

/** A stored day ("2026-12-26") in full: "Saturday 26 December 2026". Anything else comes back unchanged. */
export function formatDayLong(day: string): string {
  const n = dayNumber(day);
  if (Number.isNaN(n)) return day;
  return new Intl.DateTimeFormat("en-GB", {
    weekday: "long",
    day: "numeric",
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  })
    .format(new Date(n * 86_400_000))
    .replace(",", "");
}

const KIND_LABEL: Readonly<Record<RunKind, string>> = {
  test: "Test",
  lesson: "Lesson",
  practice: "Practice",
  recall: "Recall",
  game: "Game",
  vim: "Vim",
};

export function kindLabel(kind: RunKind): string {
  return KIND_LABEL[kind] ?? kind;
}

/**
 * A lesson run is saved under its step's id, "<unit id>.<step number>". It
 * reads as the unit's title and the step: "home-fj.10" is "F and J, step 10".
 */
function lessonLabel(mode: string): string {
  const step = /^(.+)\.(\d+)$/.exec(mode);
  const title = unitMeta(step ? step[1] : mode)?.title;
  if (title === undefined) return mode;
  return step ? `${title}, step ${Number(step[2])}` : title;
}

/**
 * A recall round is saved under "recall-<exercise id>" (`runMode` in
 * recall/score.ts) and reads as the exercise's name: "recall-find" is "Find
 * the key". Fill the keyboard with only some of the letters is saved apart,
 * under "recall-fill-part", and its name says so, in few enough words to be
 * read whole in the History table.
 */
function recallLabel(mode: string): string {
  const id = mode.replace(/^recall-/, "");
  const inPart = id === "fill-part";
  const name = getExercise(inPart ? "fill" : id)?.name;
  if (name === undefined) return mode;
  return inPart ? `${name}, in part` : name;
}

/** A Vim unit reads as its title, a round of practice as "Vim practice: Target hop". */
function vimLabel(mode: string): string {
  const practice = vimModeOfRun(mode);
  return practice ? `Vim practice: ${practice.name}` : (vimUnit(mode)?.title ?? mode);
}

/**
 * A stored mode id as it reads on the page: "time-30" becomes "time 30",
 * "practice-slow-pairs" becomes "slow pairs", a lesson is named by its unit
 * and step ("F and J, step 10"), a game by its title ("Word Rain"), a recall
 * round by its exercise ("Find the key") and Vim by its unit or its kind of
 * practice. The id of something that no longer exists stays as it is.
 */
export function modeLabel(kind: RunKind, mode: string): string {
  if (kind === "test") return mode.replace("-", " ");
  if (kind === "practice") return mode.replace(/^practice-/, "").replace(/-/g, " ");
  if (kind === "lesson") return lessonLabel(mode);
  if (kind === "game") return gameBySlug(mode)?.title ?? mode;
  if (kind === "recall") return recallLabel(mode);
  if (kind === "vim") return vimLabel(mode);
  return mode;
}

/** A key as it is written in a list: the character itself, or a name for Space and Enter. */
export function keyLabel(key: string): string {
  if (key === " ") return "Space";
  if (key === "\n") return "Enter";
  if (key === "\t") return "Tab";
  return key;
}
