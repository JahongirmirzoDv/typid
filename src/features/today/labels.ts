/**
 * What the daily session calls its parts, and the one line under each name.
 * Pure, so the words are checked by tests.
 */
import type { DayState, Part, Plan } from "./plan";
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
    case "text":
      return "Real text";
    case "recap":
      return "Recap";
  }
}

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
    case "new":
      return done ? `${part.unit.title}: learned today` : part.unit.title;
    case "weak":
    case "text": {
      if (done) {
        // Speed to the nearest whole; accuracy rounded down, as on every result screen.
        return `${Math.round(done.wpm ?? 0)} wpm, ${Math.floor(done.accuracy ?? 0)}% accuracy`;
      }
      const length = plural(Math.round(part.seconds / 60), "minute");
      if (part.id === "weak") return `${length} of real words`;
      return `${length} of ${part.source === "phrases" ? "short phrases" : "sentences"}`;
    }
    case "recap":
      return done ? "Done" : "How today went";
  }
}

/**
 * The line under the page title: about how long the session is, or how much
 * of it is left. `begun` says the learner has already started today; left
 * out, a session counts as begun once one of its parts is done.
 */
export function sessionLead(plan: Plan, begun = plan.parts.some((p) => p.done)): string {
  if (plan.minutesLeft <= 0) return "Only the recap is left.";
  const about = `About ${plural(plan.minutesLeft, "minute")}`;
  return begun ? `${about} left. Carry on where you stopped.` : `${about}. Follow the steps one by one: there is nothing to choose.`;
}
