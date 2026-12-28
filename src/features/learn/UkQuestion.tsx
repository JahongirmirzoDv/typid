"use client";

import { useEffect, useRef } from "react";
import { Button, Dialog, Kbd } from "@/ui";
import { useUkQuestion } from "./ukKeyboard";

/** Asks a learner whose keys have shown it whether they have a UK keyboard. `calm` as in `useUkQuestion`. */
export function UkQuestion({ calm }: { calm: boolean }) {
  const { open, answer } = useUkQuestion(calm);
  const text = useRef<HTMLParagraphElement>(null);

  // It opens on a key press, and more may be on their way. On the text, a Space or an Enter answers nothing.
  useEffect(() => {
    if (open) text.current?.focus();
  }, [open]);

  return (
    <Dialog open={open} onClose={() => open && answer(false)} title="Do you have a UK keyboard?">
      {open && (
        <>
          <p ref={text} tabIndex={-1} className="leading-relaxed text-sub outline-none!">
            Choose Yes if your keys have <Kbd>&quot;</Kbd> above the <Kbd>2</Kbd> and <Kbd>@</Kbd> above the{" "}
            <Kbd>&apos;</Kbd>. You can change this later in the settings.
          </p>
          <div className="mt-6 flex flex-wrap gap-3">
            <Button variant="primary" onClick={() => answer(true)}>
              Yes, show UK keys
            </Button>
            <Button onClick={() => answer(false)}>No</Button>
          </div>
        </>
      )}
    </Dialog>
  );
}
