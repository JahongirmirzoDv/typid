"use client";

import { Cloud, CloudOff, Download, FileSpreadsheet, Keyboard, KeyRound, RefreshCw, ShieldCheck, Trash2, Upload } from "lucide-react";
import dynamic from "next/dynamic";
import { useEffect, useId, useRef, useState, useSyncExternalStore, type ChangeEvent } from "react";
import { loadToday } from "@/features/motivation/today";
import { downloadBackup, eraseEverything, parseBackup, restoreBackup, type Backup } from "@/store/backup";
import { localDay, recentResults, requestPersistence } from "@/store/db";
import { PROBLEMS, SYNC_ABOUT, SYNC_IS_OFF } from "@/features/sync/messages";
import { useSyncStatus } from "@/features/sync/status";
import { useProgress } from "@/store/progress";
import { useSettings } from "@/store/settings";
import { endedElsewhere, onSyncSwitch, readSync } from "@/store/syncState";
import { Button, Dialog, toast } from "@/ui";
import { resultsFileName, resultsToCsv } from "./csv";
import { backupNudge, forgetSavedPlaces, formatDay, summarizeBackup } from "./data";
import { Row } from "./rows";

// Loaded as its own chunk, when this page is opened: it brings the code for syncing along, and every page
// fetches the code of this one ahead. A failed fetch must not reach the page: with nothing to catch it, an
// error screen would take the place of every setting.
const SyncRow = dynamic(
  () =>
    import("@/features/sync/SyncRow")
      .then((m) => m.SyncRow)
      .catch(() => SyncRowMissing),
  { ssr: false, loading: () => <SyncRowWaiting /> },
);

type Stored = "on" | "off" | "removed";
const storedSync = (): Stored => (readSync() !== null ? "on" : endedElsewhere() ? "removed" : "off");

/** Whether sync is on, as it is stored: known without the code for syncing. */
function useStoredSync(): Stored {
  return useSyncExternalStore(onSyncSwitch, storedSync, () => "off");
}

/** How things stand, in the words and the room of `StatusLine` in SyncRow.tsx. */
function SyncStands({ stored }: { stored: Stored }) {
  const trouble = useSyncStatus((s) => (stored === "on" && !s.working ? s.problem : null));
  return (
    <div className="text-sm">
      <div className="flex items-start gap-2 text-text">
        {stored === "on" ? (
          <Cloud aria-hidden size={18} className="mt-px shrink-0 text-main" />
        ) : (
          <CloudOff aria-hidden size={18} className="mt-px shrink-0 text-sub" />
        )}
        <span>{stored === "on" ? "Sync is on." : stored === "removed" ? PROBLEMS.removed : SYNC_IS_OFF}</span>
      </div>
      {trouble && <p className="mt-2 rounded-theme border border-main px-3 py-2 text-text">{PROBLEMS[trouble]}</p>}
    </div>
  );
}

const SYNC_BUTTONS = {
  on: [
    { Icon: RefreshCw, label: "Sync now" },
    { Icon: KeyRound, label: "Show my code" },
    { Icon: Keyboard, label: "I have a code" },
    { Icon: null, label: "Turn sync off" },
  ],
  off: [
    { Icon: Cloud, label: "Turn sync on" },
    { Icon: Keyboard, label: "I have a code" },
  ],
} as const;

/** `SyncRow` until it is there: the same words and buttons, so that nothing below it moves. */
function SyncRowWaiting() {
  const stored = useStoredSync();
  return (
    <Row id="sync" stacked>
      <div className="max-w-2xl space-y-4">
        <SyncStands stored={stored} />
        {stored !== "on" && <p className="text-sm text-sub">{SYNC_ABOUT}</p>}
        <div className="flex flex-wrap gap-2">
          {SYNC_BUTTONS[stored === "on" ? "on" : "off"].map(({ Icon, label }) => (
            <Button key={label} variant={Icon ? "secondary" : "ghost"} disabled>
              {Icon && <Icon aria-hidden size={16} />}
              {label}
            </Button>
          ))}
        </div>
      </div>
    </Row>
  );
}

/** Takes the place of `SyncRow` when its code did not arrive. */
function SyncRowMissing() {
  const stored = useStoredSync();
  return (
    <Row id="sync" stacked>
      <div className="max-w-2xl space-y-4">
        <SyncStands stored={stored} />
        <p className="text-sm text-text">
          The buttons for sync did not load. Check your connection, then load this page again.
        </p>
      </div>
    </Row>
  );
}

function saveFile(name: string, text: string, type: string): void {
  const url = URL.createObjectURL(new Blob([text], { type }));
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  document.body.append(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

const plural = (n: number, one: string, many: string) => `${n.toLocaleString("en")} ${n === 1 ? one : many}`;

/**
 * For after an erase or a restore, so nothing of the learner who was here
 * before stays on screen or resumes: no half-done lesson reopens in the
 * middle, and the header reads today's minutes again from what is stored now.
 */
async function showStoredData(): Promise<void> {
  try {
    forgetSavedPlaces(window.sessionStorage);
  } catch {
    // Session storage is switched off, so no place was saved.
  }
  await loadToday(Date.now());
}

/** Where the data lives, when it was last backed up, and a nudge when a backup is due. */
function StorageNote() {
  const ready = useProgress((s) => s.hydrated);
  const lastBackupAt = useProgress((s) => s.lastBackupAt);
  const firstSeenAt = useProgress((s) => s.firstSeenAt);
  const lessons = useProgress((s) => s.lessons);
  // Read once when the row appears; a reminder does not need to tick.
  const [now] = useState(() => Date.now());
  const nudge = ready ? backupNudge({ lastBackupAt, firstSeenAt, lessons, now }) : null;

  return (
    <div className="max-w-2xl space-y-3 text-sm text-sub">
      <p>
        Your settings, your progress and your history are saved in this browser. Other websites cannot read them, but
        anyone who uses this browser on this device can open Typid and see them. They do not follow you to another
        browser or device unless you turn on syncing below. Browsers can clear saved data: when the device runs low on space,
        when you clear your browsing data, and in Safari after about a week without a visit. A backup file is the
        sure way to keep it.
      </p>
      {ready && (
        <p>
          <span className="text-text">Last backup:</span>{" "}
          {lastBackupAt === null ? "none yet" : formatDay(lastBackupAt)}
        </p>
      )}
      {nudge && (
        <p className="rounded-theme border border-main px-3 py-2 text-text">
          {nudge.fact} {nudge.ask}
        </p>
      )}
    </div>
  );
}

type Persist = "unknown" | "asking" | "kept" | "refused";

/** The backup, restore, export, keep-safe and erase tools. */
export function DataRows() {
  // What is stored counts as well: it is known before the row for syncing has arrived.
  const stored = useStoredSync();
  const syncing = useSyncStatus((s) => s.on) || stored === "on";
  const [busy, setBusy] = useState<"backup" | "restore" | "csv" | "erase" | null>(null);
  const [pending, setPending] = useState<Backup | null>(null);
  const [persist, setPersist] = useState<Persist>("unknown");
  const [erasing, setErasing] = useState(false);
  const [word, setWord] = useState("");
  const fileRef = useRef<HTMLInputElement>(null);
  const wordId = useId();

  // Show at once if the browser already agreed on an earlier visit.
  useEffect(() => {
    let alive = true;
    void navigator.storage
      ?.persisted?.()
      .then((kept) => {
        if (alive && kept) setPersist("kept");
      })
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, []);

  const backup = async () => {
    setBusy("backup");
    try {
      await downloadBackup(Date.now());
      toast("Backup downloaded. Keep the file somewhere safe.", "success");
    } catch {
      toast("The backup could not be made. Try again.", "error");
    }
    setBusy(null);
  };

  const onFile = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = ""; // Choosing the same file again must ask again.
    if (!file) return;
    let text: string;
    try {
      text = await file.text();
    } catch {
      toast("That file could not be read.", "error");
      return;
    }
    const parsed = parseBackup(text);
    if (!parsed.ok) {
      toast(parsed.reason, "error");
      return;
    }
    setPending(parsed.backup);
  };

  const restore = async () => {
    if (!pending) return;
    setBusy("restore");
    try {
      await restoreBackup(pending);
      toast("Backup restored.", "success");
    } catch {
      toast("The backup could not be restored. Try again.", "error");
    }
    // Also after a failure: the settings and the progress were replaced before it.
    await showStoredData();
    setBusy(null);
    setPending(null);
  };

  const exportCsv = async () => {
    setBusy("csv");
    try {
      const rows = await recentResults();
      if (rows.length === 0) {
        toast("There are no results yet. Finish a test or a lesson first.");
      } else {
        saveFile(resultsFileName(localDay(Date.now())), resultsToCsv(rows), "text/csv;charset=utf-8");
        toast(`Exported ${plural(rows.length, "result", "results")}.`, "success");
      }
    } catch {
      toast("The results could not be read. Try again.", "error");
    }
    setBusy(null);
  };

  const keepSafe = async () => {
    setPersist("asking");
    const kept = await requestPersistence();
    setPersist(kept ? "kept" : "refused");
    // Said aloud as well as shown under the row.
    toast(kept ? "The browser agreed to keep your data." : "The browser said no for now.", kept ? "success" : "info");
  };

  const closeErase = () => {
    setErasing(false);
    setWord("");
  };

  const erase = async () => {
    setBusy("erase");
    try {
      await eraseEverything();
      toast("Everything was erased.", "success");
    } catch {
      toast("Some data could not be erased. Try again.", "error");
    }
    // Also after a failure: the settings and the progress were reset before it.
    await showStoredData();
    setBusy(null);
    closeErase();
  };

  const summary = pending ? summarizeBackup(pending) : null;
  const canErase = word.trim().toLowerCase() === "erase";

  return (
    <>
      <Row id="storage" stacked>
        <StorageNote />
      </Row>

      <SyncRow />

      <Row id="backup">
        <Button onClick={backup} disabled={busy === "backup"}>
          <Download aria-hidden size={16} />
          Download a backup
        </Button>
      </Row>

      <Row id="restore">
        <Button onClick={() => fileRef.current?.click()} disabled={busy === "restore"}>
          <Upload aria-hidden size={16} />
          Choose a backup file
        </Button>
        <input
          ref={fileRef}
          type="file"
          accept="application/json,.json"
          onChange={onFile}
          tabIndex={-1}
          aria-hidden
          className="sr-only"
        />
        <Dialog open={pending !== null} onClose={() => setPending(null)} title="Restore this backup?">
          {summary && (
            <div className="space-y-3 text-sm text-sub">
              <p>
                {summary.madeAt === null ? "This backup" : `This backup, made on ${formatDay(summary.madeAt)},`} holds{" "}
                <span className="text-text">
                  {summary.hasSettings ? "your settings, " : ""}
                  {plural(summary.lessons, "finished lesson", "finished lessons")} and{" "}
                  {plural(summary.results, "result", "results")}
                </span>
                .
              </p>
              <p>
                Restoring it replaces everything saved in this browser now: your settings, your course progress, points
                and badges, and your history and key statistics. This cannot be undone.
              </p>
              {syncing && (
                <p className="text-text">
                  Sync is on. What your other devices have is added to the backup again the next time they sync. If you
                  do not want that, turn sync off first.
                </p>
              )}
            </div>
          )}
          <div className="mt-6 flex flex-wrap justify-end gap-2">
            <Button variant="ghost" onClick={() => setPending(null)}>
              Cancel
            </Button>
            <Button variant="danger" onClick={restore} disabled={busy === "restore"}>
              Replace my data
            </Button>
          </div>
        </Dialog>
      </Row>

      <Row id="csv">
        <Button onClick={exportCsv} disabled={busy === "csv"}>
          <FileSpreadsheet aria-hidden size={16} />
          Export results
        </Button>
      </Row>

      <Row
        id="persist"
        below={
          persist === "kept" ? (
            <p className="text-sm text-success">The browser agreed. It will not clear Typid&apos;s data to make space.</p>
          ) : persist === "refused" ? (
            <p className="text-sm text-sub">
              The browser said no for now. It decides this by itself, and visiting often or installing Typid helps. A
              backup file always works.
            </p>
          ) : undefined
        }
      >
        <Button onClick={keepSafe} disabled={persist === "asking" || persist === "kept"}>
          <ShieldCheck aria-hidden size={16} />
          {persist === "kept" ? "Kept safe" : "Keep my data safe"}
        </Button>
      </Row>

      <Row id="erase">
        <Button variant="danger" onClick={() => setErasing(true)}>
          <Trash2 aria-hidden size={16} />
          Erase everything
        </Button>
        <Dialog open={erasing} onClose={closeErase} title="Erase everything?">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (canErase && busy !== "erase") void erase();
            }}
          >
            <p className="text-sm text-sub">
              This deletes your settings, your course progress, points and badges, and your whole history from this
              browser. It cannot be undone. Download a backup first if you might want it back.
            </p>
            {syncing && (
              <p className="mt-3 text-sm text-text">
                Sync is on. It is turned off on this device first, so your other devices keep what they have. To delete
                the copy on the site too, turn sync off everywhere before you erase.
              </p>
            )}
            <label htmlFor={wordId} className="mt-4 block text-sm text-text">
              Type <span className="font-mono text-error">erase</span> to go ahead
            </label>
            <input
              id={wordId}
              type="text"
              value={word}
              onChange={(e) => setWord(e.target.value)}
              autoComplete="off"
              autoCapitalize="off"
              spellCheck={false}
              className="mt-1.5 w-full rounded-theme border border-line bg-surface px-3 py-2 font-mono text-text"
            />
            <div className="mt-6 flex flex-wrap justify-end gap-2">
              <Button variant="ghost" onClick={closeErase}>
                Cancel
              </Button>
              <Button type="submit" variant="danger" disabled={!canErase || busy === "erase"}>
                Erase everything
              </Button>
            </div>
          </form>
        </Dialog>
      </Row>

    </>
  );
}

/** "Reset settings to defaults", with a question first. */
export function ResetRow() {
  const [asking, setAsking] = useState(false);
  const reset = () => {
    useSettings.getState().reset();
    setAsking(false);
    toast("Settings are back to how they started.", "success");
  };
  return (
    <Row id="reset">
      <Button onClick={() => setAsking(true)}>Reset settings</Button>
      <Dialog open={asking} onClose={() => setAsking(false)} title="Reset every setting?">
        <p className="text-sm text-sub">
          Every setting goes back to how it started, and a theme you made yourself is removed. Your progress and your
          history stay as they are.
        </p>
        <div className="mt-6 flex flex-wrap justify-end gap-2">
          <Button variant="ghost" onClick={() => setAsking(false)}>
            Cancel
          </Button>
          <Button variant="danger" onClick={reset}>
            Reset settings
          </Button>
        </div>
      </Dialog>
    </Row>
  );
}
