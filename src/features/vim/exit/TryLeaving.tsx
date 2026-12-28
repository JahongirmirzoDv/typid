"use client";

import { Check } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { EXIT_TASKS } from "@/content/vim/exit";
import { Button } from "@/ui";
import { VimBox } from "../box";

/** The ways out to try. Nothing is written down: whoever is stuck in Vim is no learner of the course. */
export function TryLeaving() {
  const [at, setAt] = useState(0);
  const end = useRef<HTMLParagraphElement>(null);
  const done = at >= EXIT_TASKS.length;
  // The button that led here is gone, so the focus goes to what came in its place.
  useEffect(() => {
    if (done) end.current?.focus();
  }, [done]);

  if (done)
    return (
      <div className="mt-4 flex flex-col items-start gap-4">
        <p ref={end} tabIndex={-1} className="text-lg text-text outline-none">
          <Check aria-hidden className="mr-2 inline size-5 text-success" />
          You can get out of Vim now.
        </p>
        <Button onClick={() => setAt(0)}>Try it again</Button>
      </div>
    );
  return (
    <div className="mt-4">
      <p className="mb-2 font-mono text-sm tabular-nums text-sub">
        {at + 1} of {EXIT_TASKS.length}
      </p>
      <VimBox task={EXIT_TASKS[at]} hint="prompted" autoFocus={at > 0} onTry={() => {}} onNext={() => setAt((n) => n + 1)} />
    </div>
  );
}
