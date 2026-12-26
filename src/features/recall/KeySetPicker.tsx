"use client";

import Link from "next/link";
import type { Layout } from "@/content/types";
import { Kbd, Switch } from "@/ui";
import { keyLabel } from "./keyset";

/**
 * Says which keys the exercises use and lets a learner in the course switch
 * to every letter. Someone with no course progress always gets every letter.
 */
export function KeySetPicker({
  layout,
  source,
  keys,
  lettersOnly = false,
  hasTaught,
  allKeys,
  onAllKeys,
}: {
  layout: Layout;
  /** Where `keys` came from: the keys taught so far, or every letter. */
  source: "taught" | "letters";
  keys: readonly string[];
  /** True when `keys` leaves out the taught digits and punctuation (Fill the keyboard). */
  lettersOnly?: boolean;
  /** True when the course has taught the learner at least one key. */
  hasTaught: boolean;
  allKeys: boolean;
  onAllKeys(on: boolean): void;
}) {
  const noun = lettersOnly ? "letter" : "key";
  return (
    <div className="flex max-w-2xl flex-col gap-4">
      {source === "taught" ? (
        <>
          <p className="text-sub">
            You practise the {keys.length === 1 ? `one ${noun}` : `${keys.length} ${noun}s`} you have learned so far.
          </p>
          <ul aria-label="Keys you practise" className="flex flex-wrap gap-1.5">
            {keys.map((key) => (
              <li key={key}>
                <Kbd>{keyLabel(layout, key)}</Kbd>
              </li>
            ))}
          </ul>
        </>
      ) : (
        <p className="text-sub">You practise all {keys.length} letters.</p>
      )}
      {hasTaught ? (
        <Switch
          checked={allKeys}
          onChange={onAllKeys}
          label="All keys"
          hint="Use every letter, not only the keys you have learned."
        />
      ) : (
        <p className="text-sm text-sub">
          New to typing?{" "}
          <Link href="/learn/" className="rounded-sm text-main underline underline-offset-4">
            The course
          </Link>{" "}
          teaches the keys two at a time. Come back here to test what you remember.
        </p>
      )}
    </div>
  );
}
