"use client";

import { Copy } from "lucide-react";
import { useRef, useState } from "react";
import { Button } from "@/ui";

/** Lines to take along as they are. What explains them stands somewhere else, so that nothing of it gets into the file. */
export function CopyLines({ label, lines }: { label: string; lines: readonly string[] }) {
  const field = useRef<HTMLPreElement>(null);
  const [said, setSaid] = useState("");
  const text = lines.map((line) => `${line}\n`).join("");

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(text);
      setSaid("Copied.");
    } catch {
      // No clipboard here, or it refused: leave the lines ready to be copied by hand.
      window.getSelection()?.selectAllChildren(field.current!);
      setSaid("The lines are selected. Press Ctrl and C to copy them, or Cmd and C on a Mac.");
    }
  };

  return (
    <figure className="overflow-hidden rounded-theme border border-line">
      <div className="flex items-center justify-between gap-4 border-b border-line bg-surface py-1.5 pl-4 pr-2">
        <figcaption className="text-sm text-sub">{label}</figcaption>
        <Button size="sm" className="bg-surface-2" onClick={copy}>
          <Copy aria-hidden className="size-4" />
          Copy<span className="sr-only"> {label}</span>
        </Button>
      </div>
      {/* A long line goes on under itself, a little to the right: it is still one line. */}
      <pre ref={field} translate="no" className="whitespace-pre-wrap break-words px-4 py-3 font-mono text-[0.95rem] leading-relaxed text-text">
        {lines.map((line) => (
          <span key={line} className="block pl-6 -indent-6">
            {`${line}\n`}
          </span>
        ))}
      </pre>
      <p role="status" className="px-4 text-sm text-sub not-empty:pb-3">
        {said}
      </p>
    </figure>
  );
}
