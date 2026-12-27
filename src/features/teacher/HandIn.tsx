"use client";

import { FileDown } from "lucide-react";
import { useId, useRef, useState, type FormEvent } from "react";
import { cleanLabel } from "@/lib/linkCode";
import { recentResults } from "@/store/db";
import { getProgress } from "@/store/progress";
import { Button } from "@/ui";
import type { Assignment } from "./assignment";
import { FIELD, Problem } from "./parts";
import { NAME_MAX, buildResults, resultsFileName, resultsText } from "./results";
import { canShareFile, openShareSheet, saveFile } from "./share";

/** The file for the teacher, from what is saved in this browser right now. */
async function makeFile(assignment: Assignment, name: string): Promise<File> {
  const rows = await recentResults({ kind: "lesson" })
    // Without the saved results the file has no minutes, but the stars are still there.
    .catch(() => []);
  const results = buildResults({ assignment, name, progress: getProgress(), rows, at: Date.now() });
  return new File([resultsText(results)], resultsFileName(name, assignment.title), { type: "application/json" });
}

/** The form at the end of an assignment: a name, and the file that goes to the teacher. */
export function HandIn({ assignment }: { assignment: Assignment }) {
  const id = useId();
  const box = useRef<HTMLInputElement>(null);
  const [name, setName] = useState("");
  const [missing, setMissing] = useState(false);
  /** The name of the file, once one is on the device. */
  const [saved, setSaved] = useState<string | null>(null);
  /** True once the share sheet was used: it has no way to keep the file on every device. */
  const [shared, setShared] = useState(false);

  const handIn = async (keepHere: boolean) => {
    const clean = cleanLabel(name, NAME_MAX);
    if (clean === "") {
      setMissing(true);
      box.current?.focus();
      return;
    }
    const file = await makeFile(assignment, clean);
    if (!keepHere && canShareFile(file)) {
      setSaved(null);
      if (await openShareSheet({ files: [file], title: file.name })) {
        setShared(true);
        return;
      }
    }
    saveFile(file);
    setSaved(file.name);
  };

  return (
    <form
      noValidate
      onSubmit={(e: FormEvent) => {
        e.preventDefault();
        void handIn(false);
      }}
      className="flex max-w-2xl flex-col gap-4"
    >
      <div>
        <label htmlFor={id} className="mb-1.5 block text-text">
          Your name
        </label>
        <input
          ref={box}
          id={id}
          type="text"
          value={name}
          maxLength={NAME_MAX}
          autoComplete="off"
          spellCheck={false}
          aria-describedby={`${id}-hint`}
          aria-invalid={missing}
          onChange={(e) => {
            setName(e.target.value);
            setMissing(false);
          }}
          className={`${FIELD} max-w-sm`}
        />
        <p id={`${id}-hint`} className="mt-1.5 text-sm text-sub">
          Type a name your teacher will know. A first name or a nickname is enough: your full name is not needed.
        </p>
      </div>

      <div className="flex flex-wrap items-center gap-3">
        <Button type="submit" variant="primary" size="lg">
          <FileDown aria-hidden size={18} />
          Save my results
        </Button>
        {shared && (
          <Button variant="ghost" size="lg" onClick={() => void handIn(true)}>
            Save it on this device instead
          </Button>
        )}
        {missing && <Problem>Type your name first.</Problem>}
      </div>

      <div role="status">
        {saved !== null && (
          <p className="rounded-theme border border-success px-4 py-3 text-text">
            Your results are saved as <span className="break-all font-mono text-sm">{saved}</span>. Look for the file in your
            downloads and give it to your teacher.
          </p>
        )}
      </div>
      <p className="text-sm text-sub">
        The file holds the name you type here, the title of this assignment, and your stars, accuracy, speed, minutes and dates in
        its lessons, and nothing else from this browser.
      </p>
    </form>
  );
}
