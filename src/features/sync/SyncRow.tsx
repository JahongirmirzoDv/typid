"use client";

import { Cloud, CloudOff, Copy, Keyboard, KeyRound, RefreshCw } from "lucide-react";
import { useEffect, useId, useRef, useState, type FormEvent, type Ref } from "react";
import { Row } from "@/features/settings/rows";
import { onSyncSwitch, readSync } from "@/store/syncState";
import { Button, Dialog, toast } from "@/ui";
import { CODE_LENGTH, formatCode, newCode, parseCode } from "./code";
import { loadStatus, lookUp, syncNow, turnOff, turnOn, useSyncStatus } from "./engine";
import { PROBLEMS, lookUpProblem } from "./messages";

/** Syncing needs these parts of the browser. All current ones have them, on https. */
const canSync = () => typeof crypto !== "undefined" && crypto.subtle !== undefined && typeof CompressionStream !== "undefined";

function ago(ms: number): string {
  const minutes = Math.floor(ms / 60_000);
  if (minutes < 1) return "just now";
  if (minutes < 60) return minutes === 1 ? "1 minute ago" : `${minutes} minutes ago`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return hours === 1 ? "1 hour ago" : `${hours} hours ago`;
  const days = Math.floor(hours / 24);
  return days === 1 ? "yesterday" : `${days} days ago`;
}

/** For a button that must not be pressed just now but keeps the focus, which a disabled one loses. */
const WAITING = "aria-disabled:cursor-not-allowed aria-disabled:opacity-50";

/** What to press, as it is written on the button. */
function Named({ children }: { children: string }) {
  return <span className="text-text">{children}</span>;
}

function HowToEnter() {
  return (
    <p>
      On your other device, open Settings, find Sync your devices, and choose <Named>I have a code</Named>. Then enter
      this code there.
    </p>
  );
}

function CodeBox({ code }: { code: string }) {
  const [copied, setCopied] = useState<boolean | null>(null);
  const copy = async () => {
    // Emptied first, so that the answer to a second try is read out too.
    setCopied(null);
    try {
      await navigator.clipboard.writeText(formatCode(code));
      setCopied(true);
    } catch {
      setCopied(false);
    }
  };
  return (
    <div className="rounded-theme border border-line bg-bg p-4 text-center">
      <p data-code className="select-all break-words font-mono text-lg tracking-wide text-text sm:text-xl">
        {formatCode(code)}
      </p>
      <div className="mt-3">
        <Button onClick={() => void copy()}>
          <Copy aria-hidden size={16} />
          Copy the code
        </Button>
      </div>
      {/* Said here and not in a toast, which would lie under the dialog. */}
      <p role="status" className={`mt-2 min-h-5 ${copied === false ? "text-error" : "text-text"}`}>
        {copied === true && "Copied."}
        {copied === false && "This could not be copied. Write the code down instead."}
      </p>
    </div>
  );
}

/** Shows a new code, and starts syncing once the learner says it is kept. */
function StartDialog({ open, code, onClose, onStart }: { open: boolean; code: string | null; onClose(): void; onStart(code: string): void }) {
  const [kept, setKept] = useState(false);
  const close = () => {
    setKept(false);
    onClose();
  };
  const start = () => {
    if (!code) return;
    close();
    onStart(code);
  };
  return (
    <Dialog open={open && code !== null} onClose={close} title="Your sync code">
      {open && code && (
        <div className="space-y-4 text-sm text-sub">
          <HowToEnter />
          <CodeBox code={code} />
          <p>
            Keep it somewhere safe, and keep it to yourself. Anyone who has it can see and change your progress. If you
            lose it and your devices, nobody can bring it back.
          </p>
          <p>
            Does your other device sync already? Then choose <Named>Cancel</Named> here, choose{" "}
            <Named>I have a code</Named>, and enter the code of that device.
          </p>
          <label className="flex items-start gap-3 text-text">
            <input type="checkbox" checked={kept} onChange={(e) => setKept(e.target.checked)} className="mt-0.5 size-4 accent-main" />
            I have copied the code or written it down.
          </label>
        </div>
      )}
      <div className="mt-6 flex flex-wrap justify-end gap-2">
        <Button variant="ghost" onClick={close}>
          Cancel
        </Button>
        <Button variant="primary" onClick={start} disabled={!kept}>
          Start syncing
        </Button>
      </div>
    </Dialog>
  );
}

/** Takes a code from another device. `on`: this device syncs already, and leaves the code it has. */
function JoinDialog({ open, on, onClose, onJoin }: { open: boolean; on: boolean; onClose(): void; onJoin(code: string): void }) {
  const [text, setText] = useState("");
  const [wrong, setWrong] = useState<string | null>(null);
  const [looking, setLooking] = useState(false);
  const fieldId = useId();
  const wrongId = useId();
  // Joining cannot be undone, so an answer counts only while the learner still waits for it.
  const attempt = useRef(0);
  const callOff = () => {
    attempt.current++;
    setLooking(false);
    setWrong(null);
  };
  useEffect(
    () => () => {
      attempt.current++;
    },
    [],
  );
  const close = () => {
    callOff();
    setText("");
    onClose();
  };
  const join = async (e: FormEvent) => {
    e.preventDefault();
    if (looking) return;
    const mine = ++attempt.current;
    const parsed = await parseCode(text);
    if (mine !== attempt.current) return;
    if (!parsed.ok) {
      const length = text.replace(/[^0-9A-Za-z]/g, "").length;
      setWrong(
        parsed.reason === "length"
          ? `A code has ${CODE_LENGTH} letters and numbers. This one has ${length}.`
          : "There is a typing mistake in this code. Check it letter by letter.",
      );
      return;
    }
    if (readSync()?.code === parsed.code) {
      setWrong("This device already uses this code. If your other device shows the same code, they are joined.");
      return;
    }
    setLooking(true);
    const found = await lookUp(parsed.code);
    if (mine !== attempt.current) return;
    setLooking(false);
    if (found === "none") {
      setWrong("Nothing is saved under this code. Look at your other device: it should say Sync is on and Last synced.");
      return;
    }
    if (found !== "found") {
      setWrong(lookUpProblem(found));
      return;
    }
    close();
    onJoin(parsed.code);
  };
  return (
    <Dialog open={open} onClose={close} title="Join your other device">
      <form onSubmit={(e) => void join(e)}>
        <div className="space-y-4 text-sm text-sub">
          <p>
            What is on this device and what is on the other one are put together. Nothing is deleted. Settings such as
            the theme stay as they are on each device.
          </p>
          {on && (
            <p>
              This device stops using the code it has now. If other devices use that code too, enter the new one there
              as well.
            </p>
          )}
          <p className="text-text">
            Only enter a code from a device of your own. Everyone who has the code can see your progress, your texts and
            the name on your certificate.
          </p>
          <div>
            <label htmlFor={fieldId} className="block text-text">
              The code from your other device
            </label>
            <input
              id={fieldId}
              type="text"
              value={text}
              onChange={(e) => {
                setText(e.target.value);
                callOff();
              }}
              placeholder="ABCD-1234-EFGH-5678-JKMN-9012"
              autoComplete="off"
              autoCapitalize="characters"
              autoCorrect="off"
              spellCheck={false}
              aria-invalid={wrong !== null}
              aria-describedby={wrong ? wrongId : undefined}
              className="mt-1.5 w-full rounded-theme border border-line bg-bg px-3 py-2 font-mono text-text"
            />
          </div>
          {wrong && (
            <p id={wrongId} role="alert" className="text-error">
              {wrong}
            </p>
          )}
        </div>
        <div className="mt-6 flex flex-wrap justify-end gap-2">
          <Button variant="ghost" onClick={close}>
            Cancel
          </Button>
          <Button type="submit" variant="primary" disabled={text.trim() === ""} aria-disabled={looking} className={WAITING}>
            {looking ? "Looking…" : "Join"}
          </Button>
        </div>
      </form>
    </Dialog>
  );
}

function OffDialog({ open, onClose, onOff }: { open: boolean; onClose(): void; onOff(removeCopy: boolean): Promise<void> }) {
  const [working, setWorking] = useState(false);
  const off = async (removeCopy: boolean) => {
    if (working) return;
    setWorking(true);
    await onOff(removeCopy);
    setWorking(false);
  };
  return (
    <Dialog open={open} onClose={onClose} title="Turn sync off?">
      <div className="space-y-3 text-sm text-sub">
        <p>Your progress stays on this device either way.</p>
        <p>
          <Named>On this device:</Named> your other devices go on syncing with each other. The copy
          on the site stays. Keep your code: you need it to delete the copy later.
        </p>
        <p>
          <Named>Everywhere:</Named> the copy on the site is deleted, and your other devices stop
          syncing too. Each keeps what it has.
        </p>
      </div>
      <div className="mt-6 flex flex-col gap-2 sm:items-end">
        <Button onClick={() => void off(false)} aria-disabled={working} className={WAITING}>
          Turn off on this device
        </Button>
        <Button variant="danger" onClick={() => void off(true)} aria-disabled={working} className={WAITING}>
          Turn off everywhere and delete the copy
        </Button>
        <Button variant="ghost" onClick={onClose} disabled={working}>
          Cancel
        </Button>
      </div>
    </Dialog>
  );
}

/**
 * The state of syncing in one or two sentences. What is read out as it changes
 * is kept apart: the time since the last round goes on by itself, and that is
 * no news.
 */
function StatusLine({ ref }: { ref: Ref<HTMLDivElement> }) {
  const { on, working, syncedAt, triedAt, problem } = useSyncStatus();
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 30_000);
    return () => window.clearInterval(timer);
  }, []);

  let text: string;
  if (!on) text = problem === "removed" ? PROBLEMS.removed : "Sync is off. What you do here stays on this device.";
  else if (working) text = "Sync is on. Syncing…";
  else if (syncedAt === null) text = "Sync is on. It has not finished for the first time yet.";
  else text = `Sync is on. Last synced ${ago(Math.max(0, now - syncedAt))}.`;

  const trouble = on && !working ? problem : null;
  return (
    <div className="text-sm">
      <div ref={ref} tabIndex={-1} data-sync-status className="flex items-start gap-2 text-text">
        {on ? <Cloud aria-hidden size={18} className="mt-px shrink-0 text-main" /> : <CloudOff aria-hidden size={18} className="mt-px shrink-0 text-sub" />}
        <span>{text}</span>
      </div>
      <div role="status">
        {trouble ? (
          <p className="mt-2 rounded-theme border border-main px-3 py-2 text-text">{PROBLEMS[trouble]}</p>
        ) : (
          // Opening the page is no news either: only a round in this visit is.
          <span className="sr-only">{on && working ? "Syncing…" : on && triedAt !== null ? "Synced." : ""}</span>
        )}
      </div>
    </div>
  );
}

/** "Sync your devices" on the settings page. */
export function SyncRow() {
  const on = useSyncStatus((s) => s.on);
  const working = useSyncStatus((s) => s.working);
  const [able, setAble] = useState(true);
  /** The new code. Kept until syncing starts with it: it may be on a piece of paper by now. */
  const [fresh, setFresh] = useState<string | null>(null);
  const [starting, setStarting] = useState(false);
  const [joining, setJoining] = useState(false);
  const [showing, setShowing] = useState<string | null>(null);
  const [leaving, setLeaving] = useState(false);

  // What is stored is read once the page is up, and again when another tab turns sync on or off.
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- the prerendered page cannot know the browser
    setAble(canSync());
    loadStatus();
    return onSyncSwitch(loadStatus);
  }, []);

  // The button that turned sync on or off is gone afterwards, and the focus with it. The status line takes it.
  const line = useRef<HTMLDivElement>(null);
  const pressed = useRef(false);
  useEffect(() => {
    if (!pressed.current || leaving) return;
    pressed.current = false;
    line.current?.focus();
  }, [on, leaving]);

  const begin = async (code: string, done: string) => {
    pressed.current = true;
    const problem = await turnOn(code);
    pressed.current = false;
    const started = readSync()?.code === code;
    if (started) setFresh(null);
    if (problem === null) toast(done, "success");
    // Once sync is on, the status line says what went wrong.
    else if (!started) toast(PROBLEMS[problem], "error");
  };

  const end = async (removeCopy: boolean) => {
    pressed.current = true;
    const problem = await turnOff({ removeCopy });
    if (problem !== null) pressed.current = false;
    setLeaving(false);
    if (problem === null) toast("Sync is off. Your progress is still on this device.");
    else toast("The copy could not be deleted. Sync is still on. Try again when you are online.", "error");
  };

  const showNewCode = async () => {
    setFresh(fresh ?? (await newCode()));
    setStarting(true);
  };

  return (
    <Row id="sync" stacked>
      <div className="max-w-2xl space-y-4">
        <StatusLine ref={line} />
        {!on && (
          <p className="text-sm text-sub">
            Turn it on and you get a secret code. Enter the code on your other device, and both keep the same progress.
            Your progress is locked on this device before it is sent. Without the code it cannot be read, not even by the
            people who run Typid. Settings are not synced.
          </p>
        )}
        {!able ? (
          <p className="text-sm text-text">This browser cannot sync. Update it, or use another one.</p>
        ) : on ? (
          <div className="flex flex-wrap gap-2">
            <Button onClick={() => {
                if (!working) void syncNow();
              }} aria-disabled={working} className={WAITING}>
              <RefreshCw aria-hidden size={16} />
              Sync now
            </Button>
            <Button onClick={() => setShowing(readSync()?.code ?? null)}>
              <KeyRound aria-hidden size={16} />
              Show my code
            </Button>
            <Button onClick={() => setJoining(true)}>
              <Keyboard aria-hidden size={16} />
              I have a code
            </Button>
            <Button variant="ghost" onClick={() => setLeaving(true)}>
              Turn sync off
            </Button>
          </div>
        ) : (
          <div className="flex flex-wrap gap-2">
            <Button onClick={() => void showNewCode()}>
              <Cloud aria-hidden size={16} />
              Turn sync on
            </Button>
            <Button onClick={() => setJoining(true)}>
              <Keyboard aria-hidden size={16} />
              I have a code
            </Button>
          </div>
        )}
      </div>

      <StartDialog
        open={starting}
        code={fresh}
        onClose={() => setStarting(false)}
        onStart={(code) => void begin(code, "Sync is on. Now enter the code on your other device.")}
      />
      <JoinDialog
        open={joining}
        on={on}
        onClose={() => setJoining(false)}
        onJoin={(code) => void begin(code, "Your devices are joined. Your progress is on both.")}
      />
      <OffDialog open={leaving} onClose={() => setLeaving(false)} onOff={end} />
      <Dialog open={showing !== null} onClose={() => setShowing(null)} title="Your sync code">
        <div className="space-y-4 text-sm text-sub">
          <HowToEnter />
          {showing && <CodeBox code={showing} />}
          <p>Keep it to yourself. Anyone who has it can see and change your progress.</p>
        </div>
        <div className="mt-6 flex justify-end">
          <Button onClick={() => setShowing(null)}>Close</Button>
        </div>
      </Dialog>
    </Row>
  );
}
