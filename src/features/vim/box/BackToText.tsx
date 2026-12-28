"use client";

import { Button } from "@/ui";
import { useTouch } from "./TouchKeys";

/**
 * The first thing after the box. While the keys go to the text it says how to leave; once they do not, it is the button
 * that leads back. It can be reached with Tab all the time, so Tab never lands on something that throws work away.
 * Stands in a `group/box` whose `data-typing` says whether letters are being typed.
 */
export function BackToText({ focused, onBack, className = "" }: { focused: boolean; onBack(): void; className?: string }) {
  // On a phone the text itself says "Tap here". A tablet may still have a keyboard with a Tab.
  if (useTouch()) {
    return (
      <Button variant="primary" size="sm" onClick={onBack} className="sr-only focus-visible:not-sr-only">
        Back to the text
      </Button>
    );
  }
  return (
    <div className={`grid items-center ${className}`}>
      <p className={`col-start-1 row-start-1 text-sm text-sub ${focused ? "" : "invisible"}`}>
        <span className="group-data-[typing=true]/box:hidden">Tab: leave the box</span>
        <span className="hidden group-data-[typing=true]/box:inline">Esc, then Tab: leave the box</span>
      </p>
      <Button
        variant="primary"
        size="sm"
        onClick={onBack}
        className={`col-start-1 row-start-1 justify-self-start ${focused ? "pointer-events-none opacity-0 focus-visible:opacity-100" : ""}`}
      >
        Back to the text
      </Button>
    </div>
  );
}
