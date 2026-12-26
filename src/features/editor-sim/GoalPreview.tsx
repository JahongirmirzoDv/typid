import { describeMarked, splitMarked } from "./marked";

/**
 * The goal of a task as a small picture of the box: its text, with the cursor
 * drawn as a bar and a selection as a highlight. Screen readers get the same
 * thing in words, under `descriptionId`.
 */
export function GoalPreview({ goal, descriptionId }: { goal: string; descriptionId: string }) {
  const { before, selected, after, cursor } = splitMarked(goal);
  return (
    <figure>
      <figcaption className="text-sm text-sub">Make it look like this</figcaption>
      <div
        aria-hidden="true"
        className="mt-2 overflow-x-auto whitespace-pre rounded-theme border border-dashed border-line px-4 py-3 font-mono text-sm leading-relaxed text-text [tab-size:4]"
      >
        {before}
        {cursor && <span className="-mx-px inline-block h-[1.2em] w-0.5 rounded-full bg-caret align-text-bottom" />}
        {selected && <mark className="rounded-sm bg-main text-on-main">{selected}</mark>}
        {after}
        {/* Keeps a last, empty line tall enough to see. */}
        {"\u200b"}
      </div>
      <p id={descriptionId} className="sr-only">
        Goal. {describeMarked(goal)}
      </p>
    </figure>
  );
}
