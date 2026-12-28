/**
 * Makes the text of one drill of the day out of a kind of practice the site
 * has anyway. Pure, but heavy: the builders carry their texts with them, so
 * the page loads this only when a drill begins.
 */
import { TypingSession } from "@/engine/session";
import type { Token } from "@/engine/types";
import { splitParts } from "@/features/practice/merge";
import { getMode } from "@/features/practice/modes";
import type { Plan as RunPlan } from "@/features/practice/Runner";
import type { Built, PracticeContext, PracticeMode } from "@/features/practice/types";
import type { Drill } from "./fast";

/** More rounds than any drill needs; it only keeps an empty round from going on for ever. */
const MOST_ROUNDS = 40;

/** A round of practice is a minute or less. This puts as many together as the drill has words of five characters. */
function stretch(first: Built, mode: PracticeMode, ctx: PracticeContext, words: number): Token[] {
  const tokens = [...(first.tokens ?? [])];
  const length = () => tokens.reduce((n, t) => n + t.text.length + 1, 0);
  for (let round = 1; round < MOST_ROUNDS && length() < words * 5; round++) {
    tokens.push(...(mode.build({ ...ctx, seed: `${ctx.seed}:${round}` }).tokens ?? []));
  }
  return tokens.map((t, i) => ({ ...t, sep: i === tokens.length - 1 ? "" : " " }));
}

/** What the runner of the practice pages needs for this drill; null when there is nothing to type. */
export function buildDrill(drill: Drill, context: Omit<PracticeContext, "options">): RunPlan | null {
  const mode = getMode(drill.mode);
  if (!mode) return null;
  const ctx: PracticeContext = { ...context, options: drill.options };
  const built = mode.build(ctx);
  if (built.source) {
    const session = { ...built.session, end: { kind: "time" as const, seconds: drill.minutes * 60 } };
    return { built: { ...built, session }, parts: null, stream: new TypingSession(built.source, session), play: mode.play };
  }
  if (built.empty || !built.tokens?.length) return null;
  const tokens = drill.words > 0 ? stretch(built, mode, ctx, drill.words) : built.tokens;
  return { built: { ...built, tokens }, parts: splitParts(tokens, built.parts), stream: null, play: mode.play };
}

/** Where a passage is from: "From Emma by Jane Austen." */
export function quoteCredit(quote: Built["quote"]): string | null {
  return quote ? `From ${quote.source} by ${quote.author}.` : null;
}
