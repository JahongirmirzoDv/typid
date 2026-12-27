"use client";

import { Copy, Send, Swords } from "lucide-react";
import { useId, useRef, useState } from "react";
import { Button, Dialog } from "@/ui";
import { NAME_MAX, challengeLink, type Challenge } from "./challenge";

const FIELD = "block w-full rounded-theme border border-line bg-surface px-3 py-2 text-sm text-text placeholder:text-sub";

function Body({
  challenge,
  name,
  onName,
  onClose,
}: {
  challenge: Challenge;
  name: string;
  onName(name: string): void;
  onClose(): void;
}) {
  const linkRef = useRef<HTMLInputElement>(null);
  const nameId = useId();
  const linkId = useId();
  /** What came of the last press. It is said here because a message outside an open dialog is hidden behind it. */
  const [said, setSaid] = useState("");
  const link = challengeLink({ ...challenge, name }, window.location.origin);

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(link);
      setSaid("Copied. Paste it in a message to your friend.");
    } catch {
      // No clipboard here, or it refused: leave the link ready to be copied by hand.
      linkRef.current?.focus();
      linkRef.current?.select();
      setSaid("The link is selected. Press Ctrl and C to copy it, or Cmd and C on a Mac.");
    }
  };

  const send = async () => {
    setSaid("");
    try {
      await navigator.share({
        title: "A typing challenge",
        text: `I typed ${challenge.wpm} WPM with ${challenge.accuracy}% accuracy on Typid. Can you beat it?`,
        url: link,
      });
    } catch (error) {
      // Closing the share sheet without sending is no fault.
      if ((error as { name?: unknown } | null)?.name === "AbortError") return;
      setSaid("Sending did not work here. Copy the link instead.");
    }
  };

  return (
    <div className="flex flex-col gap-5">
      <p className="text-sub">Send this link to a friend. They type the same text and race against you.</p>

      <div>
        <label htmlFor={nameId} className="mb-2 block text-sm text-sub">
          Your name, if you like
        </label>
        <input
          id={nameId}
          value={name}
          maxLength={NAME_MAX}
          autoComplete="off"
          onChange={(e) => {
            onName(e.target.value);
            setSaid("");
          }}
          className={FIELD}
        />
      </div>

      <div>
        <label htmlFor={linkId} className="mb-2 block text-sm text-sub">
          The link
        </label>
        <input
          id={linkId}
          ref={linkRef}
          readOnly
          value={link}
          onFocus={(e) => e.target.select()}
          className={`${FIELD} truncate font-mono`}
        />
      </div>

      <div className="flex flex-wrap items-center gap-3">
        <Button variant="primary" onClick={() => void copy()}>
          <Copy aria-hidden size={16} />
          Copy the link
        </Button>
        {typeof navigator.share === "function" && (
          <Button onClick={() => void send()}>
            <Send aria-hidden size={16} />
            Send
          </Button>
        )}
        <Button variant="ghost" onClick={onClose}>
          Close
        </Button>
      </div>
      <p role="status" className="min-h-5 text-sm text-main">
        {said}
      </p>

      <p className="text-sm text-sub">
        The link holds the text, your speed from start to finish, your accuracy and your name if you give one. Nothing else.
      </p>
    </div>
  );
}

/** Opens a dialog with a link to this challenge, to copy or to send to a friend. */
export function ChallengeButton({ challenge, label = "Challenge a friend" }: { challenge: Challenge; label?: string }) {
  const [open, setOpen] = useState(false);
  const [name, setName] = useState("");
  const close = () => setOpen(false);
  return (
    <>
      <Button onClick={() => setOpen(true)} aria-haspopup="dialog">
        <Swords aria-hidden size={16} />
        {label}
      </Button>
      <Dialog open={open} onClose={close} title={label}>
        {/* Mounted only while open: the link needs the browser, and what was said last time is over. */}
        {open && <Body challenge={challenge} name={name} onName={setName} onClose={close} />}
      </Dialog>
    </>
  );
}
