/**
 * What the daily session calls its parts, and the one line under each name.
 * Pure, so the words are checked by tests.
 */
import { modeInfo } from "@/features/practice/catalog";
import type { DayState, LaterUnit, Part, Plan } from "./plan";
import { reviewQueue, reviewTally } from "./review";

const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

export function partTitle(part: Part): string {
  switch (part.id) {
    case "review":
      return "Reviews";
    case "new":
      if (part.first) return "Start the course";
      return part.unit.newKeys.length > 0 ? "New keys" : "Next unit";
    case "weak":
      return "Weak keys";
    case "speed":
      return "Speed drill";
    case "steady":
      return "Steady drill";
    case "text":
      return "Real text";
    case "recap":
      return "Recap";
    default:
      return "One more unit";
  }
}

/** The kind of practice a drill is: "Top words". */
export const drillTitle = (mode: string): string => modeInfo(mode)?.title ?? "";

/** One short line on what a part holds, or how it went once it is done. */
export function partDetail(part: Part, state: DayState): string {
  const done = state.done[part.id];
  if (done?.skipped) return "Skipped today";

  switch (part.id) {
    case "review": {
      const tally = reviewTally(state.review);
      if (done) return `${tally.remembered} of ${tally.reviewed} remembered`;
      if (state.review && tally.reviewed >= part.keys.length) {
        // Every key has had its first go: what is left are the missed ones coming round again.
        return `${plural(reviewQueue(state.review).length, "key")} to look at again`;
      }
      if (tally.reviewed > 0) return `${tally.reviewed} of ${part.keys.length} done`;
      const due = `${plural(part.keys.length, "key")} due`;
      return part.waiting > 0 ? `${due}, ${part.waiting} more another day` : due;
    }
    case "weak":
    case "speed":
    case "steady":
    case "text":
      // Speed to the nearest whole; accuracy rounded down, as on every result screen.
      return done ? `${Math.round(done.wpm ?? 0)} wpm, ${Math.floor(done.accuracy ?? 0)}% accuracy` : typedDetail(part, state);
    case "recap":
      return done ? "Done" : "How today went";
    default:
      return done ? `${part.unit.title}: learned today` : part.unit.title;
  }
}

/** What there is to type. On a day of drills also one sentence on why. */
function typedDetail(part: Extract<Part, { id: "weak" | "speed" | "steady" | "text" }>, state: DayState): string {
  if ("drill" in part) return `${part.id === "text" ? "A passage from a book" : drillTitle(part.drill.mode)}. ${part.drill.why}`;

  const length = plural(Math.round(part.seconds / 60), "minute");
  if (part.id === "text") return `${length} of ${part.source === "phrases" ? "short phrases" : "sentences"}`;
  if (part.kind === "fast") return `${length} of real words that lean on your weakest keys`;
  // Of few keys there are few real words, and the drill is filled up with letter groups. So it is not called words.
  if (part.missed && !state.done.review) return `${length} of practice, with any keys you miss in the reviews`;
  return part.missed?.length ? `${length} of words with the keys you missed` : `${length} of practice with the keys you know`;
}

/** What to say about the next unit of the course on a day that does not ask for it, and the words of the link to it. */
export function laterLines({ unit, why }: LaterUnit): { text: string; link: string } {
  const newKeys = unit.newKeys.length > 0;
  if (why === "fast") return { text: `You have begun the course too. Next there: ${unit.title}.`, link: "Open the next unit" };
  if (!newKeys) return { text: `The course can wait for a day. Next there: ${unit.title}.`, link: "Open the next unit anyway" };
  const kind =
    why === "back"
      ? "New keys can wait until the ones you know feel easy again."
      : "Some keys slipped away today. That happens to everyone, so new keys can wait for another day.";
  return { text: `${kind} Next in the course: ${unit.title}.`, link: "Learn new keys anyway" };
}

/**
 * The line under the page title: about how long the session is, or how much
 * of it is left. `begun` says the learner has already started today; left
 * out, a session counts as begun once one of its parts is done.
 */
export function sessionLead(plan: Plan, begun = plan.parts.some((p) => p.done)): string {
  if (plan.minutesLeft <= 0) return "Only the recap is left.";
  const minutes = plural(plan.minutesLeft, "minute");
  if (begun) return `About ${minutes} left. Carry on where you stopped.`;
  if (plan.away !== null) {
    const back = `Welcome back! It has been ${plural(plan.away, "day")}`;
    return plan.kind === "back"
      ? `${back}, and forgetting a little is normal. So today is an easy day: about ${minutes}, and no new keys.`
      : `${back}. Today takes about ${minutes}: follow the steps one by one.`;
  }
  if (plan.kind === "fast") return `About ${minutes} of drills. This is a suggestion: skip any part you do not want.`;
  return `About ${minutes}. Follow the steps one by one: there is nothing to choose.`;
}
