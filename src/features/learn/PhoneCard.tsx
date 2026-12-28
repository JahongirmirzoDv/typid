"use client";

import { Keyboard, Send } from "lucide-react";
import { useId, useState } from "react";
import { GAMES } from "@/features/games/catalog";
import { EXERCISES } from "@/features/recall/exercises";
import { openShareSheet } from "@/features/teacher/share";
import { Button, ButtonLink } from "@/ui";
import { useNoKeyboard } from "./device";

/** What works without a keyboard: e2e/phone.spec.ts plays each of these on a phone. */
const PLACES: readonly { title: string; links: readonly { href: string; name: string }[] }[] = [
  {
    title: "Exercises where you tap the answer",
    links: EXERCISES.filter((e) => e.input === "choose").map((e) => ({ href: `/recall/${e.id}/`, name: e.name })),
  },
  {
    title: "Games you play with the keyboard on your screen",
    links: GAMES.map((g) => ({ href: `/games/${g.slug}/`, name: g.title })),
  },
];

/** Hands the address over: the share sheet, or a copy. Returns what there is to say about it. */
async function sendLink(url: string): Promise<string> {
  if (typeof navigator.share === "function" && (await openShareSheet({ title: "Typid", url }))) return "";
  try {
    await navigator.clipboard.writeText(url);
    return "Link copied. Paste it into a message to yourself.";
  } catch {
    return `Type this address on the computer: ${url}`;
  }
}

/**
 * For a phone or tablet where no real key has been pressed yet: what the
 * lessons need, a way to carry on at a computer, and what works right here.
 * Nothing at all for everyone else.
 */
export function PhoneCard({
  path,
  lesson = false,
  className = "",
}: {
  /** The page to open on the computer. */
  path: string;
  /** True inside a lesson, where the words are about that one. */
  lesson?: boolean;
  className?: string;
}) {
  const shown = useNoKeyboard();
  const [open, setOpen] = useState(false);
  const [said, setSaid] = useState("");
  const id = useId();
  if (!shown) return null;

  // Shown in the browser only, so the window can be asked. A phone has one short side, a tablet none.
  const device = window.matchMedia("(min-width: 37.5rem) and (min-height: 37.5rem)").matches ? "tablet" : "phone";

  return (
    <section
      aria-labelledby={`${id}-text`}
      className={`relative flex w-full flex-col gap-3 rounded-theme bg-surface p-4 text-left ${className}`}
    >
      <div className="flex items-start gap-3">
        <Keyboard aria-hidden className="mt-0.5 size-5 shrink-0 text-main" />
        <p id={`${id}-text`} className="text-text">
          {lesson
            ? "This lesson needs a real keyboard. Open it on a computer."
            : "The lessons need a real keyboard. Open them on a computer."}
        </p>
      </div>

      <div className="flex flex-wrap gap-2">
        <Button
          variant="primary"
          className="min-h-11"
          onClick={async () => setSaid(await sendLink(new URL(path, window.location.href).href))}
        >
          <Send aria-hidden className="size-4" />
          Send me the link
        </Button>
        <Button
          className="min-h-11 bg-surface-2"
          aria-expanded={open}
          aria-controls={`${id}-more`}
          onClick={() => setOpen(!open)}
        >
          What I can do on this {device}
        </Button>
      </div>

      <p role="status" className="text-sm text-sub [overflow-wrap:anywhere] empty:absolute">
        {said}
      </p>

      <div id={`${id}-more`} hidden={!open} className="space-y-4">
        {open &&
          PLACES.map(({ title, links }, i) => (
            <div key={title}>
              <p id={`${id}-${i}`} className="text-sm text-sub">
                {title}
              </p>
              <ul aria-labelledby={`${id}-${i}`} className="mt-2 flex flex-wrap gap-2">
                {links.map(({ href, name }) => (
                  <li key={href}>
                    <ButtonLink href={href} prefetch={false} className="min-h-11 bg-surface-2">
                      {name}
                    </ButtonLink>
                  </li>
                ))}
              </ul>
            </div>
          ))}
      </div>
    </section>
  );
}
