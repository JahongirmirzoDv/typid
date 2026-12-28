"use client";

import { ArrowRight, Check } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { Rich } from "@/features/guides/Rich";
import { isTouchOnly } from "@/features/editor-sim/dom";
import { ButtonLink } from "@/ui";
import { VimFreeBox, VimKeys } from "../box";
import { nothingHasFocus } from "../box/Screen";
import { DONE, LOST, START, STEPS, begin, take } from "./firstSteps";

/** The menu stays when the page changes, and the link in it that was pressed keeps the focus. It has no more use for the keys. */
function ledHere(el: Element | null): boolean {
  const bare = (path: string) => path.replace(/\/$/, "");
  return el instanceof HTMLAnchorElement && bare(el.pathname) === bare(window.location.pathname);
}

/** The box on the front page, with one thing to do in it that works at once. */
export function TryFirst({ live }: { live: boolean }) {
  const [place, setPlace] = useState(begin);
  const done = place.step >= STEPS.length;
  const root = useRef<HTMLElement>(null);
  // The box waits for keys only where its text can be seen. Otherwise Space and the arrows are for reading on.
  useEffect(() => {
    if (!live || isTouchOnly() || !(nothingHasFocus() || ledHere(document.activeElement))) return;
    const placeOf = (what: string) => [...root.current!.querySelectorAll(what)].at(-1)!.getBoundingClientRect();
    // With the focus, the status line stays at the edge of the window, over the lines that go on below it.
    const readable = placeOf(".vb").top >= 0 && placeOf(".vb-code").bottom + placeOf(".vb-status").height <= window.innerHeight;
    if (readable) root.current!.querySelector<HTMLElement>(".vb-input")!.focus({ preventScroll: true });
  }, [live]);
  return (
    <section ref={root} aria-labelledby="try-it" className="flex flex-col gap-4">
      <div className="flex items-center justify-between gap-4">
        <h2 id="try-it" className="font-semibold text-text">
          Try it
        </h2>
        <span className="flex gap-1.5" role="img" aria-label={`${place.step} of ${STEPS.length} done`}>
          {STEPS.map((step, i) => (
            <span key={step.keys + i} className={`h-1.5 w-6 rounded-full ${i < place.step ? "bg-main" : "bg-surface-2"}`} />
          ))}
        </span>
      </div>
      {/* Room for the longest step, so that the text under it stays where it is. */}
      <p aria-live="polite" className="min-h-[5.25rem] text-lg leading-7 text-text sm:min-h-14">
        {done ? (
          <>
            <Check aria-hidden className="mr-2 inline size-5 text-success" />
            {DONE}
          </>
        ) : place.lost ? (
          LOST
        ) : (
          <Rich text={STEPS[place.step].say} />
        )}
      </p>
      <div className="flex min-h-11 items-center">
        {done ? (
          <ButtonLink href="/vim/vim-modes/" variant="primary">
            Start from zero
            <ArrowRight aria-hidden className="size-4" />
          </ButtonLink>
        ) : (
          <VimKeys keys={STEPS[place.step].keys} next={place.lost ? undefined : place.at} />
        )}
      </div>
      {/* A box that is there before the page is ready would lose the first key, so it takes no keys until then. */}
      <VimFreeBox key={live ? "live" : "still"} start={START} onKey={(key, pressed, before) => setPlace((p) => take(p, key, before, pressed.state))} onRestart={() => setPlace(begin)} />
    </section>
  );
}
