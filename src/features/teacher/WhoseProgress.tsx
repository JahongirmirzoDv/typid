"use client";

import { FileDown } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { plural } from "@/features/stats/format";
import { useProgress } from "@/store/progress";
import { readSync } from "@/store/syncState";
import { Button, Card } from "@/ui";
import { earlierLearner, startClean, type EarlierLearner } from "./newLearner";
import { Problem } from "./parts";
import { saveFile } from "./share";

type Step = "ask" | "save" | "check";

const TITLES: Readonly<Record<Step, string>> = {
  ask: "This browser already has progress. Is it yours?",
  save: "First, save the progress that is here",
  check: "Is the file there?",
};

const PROBLEMS = {
  noFile: "The file could not be made. Nothing was removed. Try again, or ask your teacher.",
  changed: "Something new was saved here after the file was made. Save the file again, so that nothing is missing from it.",
  failed: "That did not work. Nothing was removed. Try again, or ask your teacher.",
};

/** What is here, in a few words that help to tell whose it is: "1 lesson learned, 120 points". */
function useHere(): string {
  const learned = useProgress((s) => Object.values(s.units).filter((unit) => unit.checkPassed).length);
  const xp = useProgress((s) => s.xp);
  return [learned > 0 && `${plural(learned, "lesson")} learned`, xp > 0 && plural(xp, "point")].filter(Boolean).join(", ");
}

/**
 * Asks whose progress this browser holds before an assignment opens. Somebody
 * else gets a clean start in three steps: the progress goes into a file, they
 * say that they can see the file (a page cannot know whether a download
 * arrived), and only then is it taken out of this browser.
 */
export function WhoseProgress({
  title,
  code,
  onBack,
  onMine,
  onClean,
}: {
  /** The title of the assignment that waits, and the code of its link. */
  title: string;
  code: string;
  /** Set when the learner said by themselves that it is not theirs: the question is left out. */
  onBack: (() => void) | null;
  onMine(): void;
  /** Called when this browser holds the new learner's assignment and nothing else. */
  onClean(): void;
}) {
  const [step, setStep] = useState<Step>(onBack ? "save" : "ask");
  const [file, setFile] = useState<EarlierLearner | null>(null);
  const [seen, setSeen] = useState(false);
  const [problem, setProblem] = useState<keyof typeof PROBLEMS | null>(null);
  const [working, setWorking] = useState(false);
  // A second click comes before the buttons are drawn as switched off.
  const busy = useRef(false);
  const [syncing] = useState(() => readSync() !== null);
  const here = useHere();
  const heading = useRef<HTMLHeadingElement>(null);
  const moved = useRef(onBack !== null);

  // The button that was pressed is gone, so whoever pressed it goes on from the title. Opening the page moves nothing.
  useEffect(() => {
    if (moved.current) heading.current?.focus();
    moved.current = true;
  }, [step]);

  const go = (to: Step, why: keyof typeof PROBLEMS | null = null) => {
    setStep(to);
    setProblem(why);
    setSeen(false);
  };

  const oneAtATime = async (work: () => Promise<void>) => {
    if (busy.current) return;
    busy.current = true;
    setWorking(true);
    setProblem(null);
    await work();
    busy.current = false;
    setWorking(false);
  };

  const save = () =>
    oneAtATime(async () => {
      try {
        const made = await earlierLearner(Date.now());
        saveFile(new File([made.text], made.name, { type: "application/json" }));
        setFile(made);
        go("check");
      } catch {
        setProblem("noFile");
      }
    });

  const start = () =>
    oneAtATime(async () => {
      if (!file) return;
      const result = await startClean(file, { code, at: Date.now() });
      if (result === "done") onClean();
      else if (result === "changed") go("save", "changed");
      else setProblem("failed");
    });

  return (
    <Card className="mb-16 flex max-w-2xl flex-col gap-5 p-6">
      <h2 ref={heading} tabIndex={-1} className="scroll-mt-24 text-xl font-semibold tracking-tight text-text">
        {TITLES[step]}
      </h2>
      {problem && <Problem>{PROBLEMS[problem]}</Problem>}

      {step === "ask" && (
        <>
          <p className="break-words text-sub">
            From before you opened “{title}”
            {here !== "" && `: ${here}`}.
          </p>
          <div className="flex flex-wrap gap-3">
            <Button variant="primary" size="lg" onClick={onMine}>
              Yes, go on
            </Button>
            <Button variant="secondary" size="lg" className="border border-line" onClick={() => go("save")}>
              No, I am someone else
            </Button>
          </div>
        </>
      )}

      {step === "save" && (
        <>
          <p className="text-text">
            Then you get a clean start. The file is for the learner who was here before: with it they can bring everything back, on
            the settings page under Restore from a backup.
          </p>
          {syncing && (
            <p className="text-text">
              Sync is on. It is turned off in this browser before you start, so your progress never mixes with theirs. Their sync code
              brings back everything up to the last sync.
            </p>
          )}
          <p className="text-sm text-sub">Settings, such as the theme and the sounds, stay as they are.</p>
          <div className="flex flex-wrap gap-3">
            <Button variant="primary" size="lg" disabled={working} onClick={() => void save()}>
              <FileDown aria-hidden size={18} />
              Save the file
            </Button>
            <Button variant="ghost" size="lg" disabled={working} onClick={() => (onBack ? onBack() : go("ask"))}>
              Go back
            </Button>
          </div>
        </>
      )}

      {step === "check" && file && (
        <>
          <p className="text-text">
            Look in the downloads of this device for <span className="font-mono text-sm wrap-anywhere">{file.name}</span>. This page
            cannot see whether it arrived.
          </p>
          <label className="flex cursor-pointer items-center gap-3 text-text">
            <input type="checkbox" checked={seen} disabled={working} onChange={(e) => setSeen(e.target.checked)} className="size-5 shrink-0 accent-main" />
            I can see the file
          </label>
          <p className="text-sm text-sub">
            Start clean takes the progress from before out of this browser.{" "}
            {syncing ? "After that it is in the file, and in the copy that is synced." : "After that it is only in the file."}
          </p>
          <div className="flex flex-wrap gap-3">
            <Button variant="primary" size="lg" disabled={!seen || working} onClick={() => void start()}>
              {working ? "One moment…" : "Start clean"}
            </Button>
            <Button variant="ghost" size="lg" disabled={working} onClick={() => go("save")}>
              Go back
            </Button>
          </div>
        </>
      )}
    </Card>
  );
}
