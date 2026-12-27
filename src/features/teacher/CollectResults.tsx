"use client";

import { FolderOpen } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { plural } from "@/features/stats/format";
import { Button } from "@/ui";
import { openFiles, type OpenedFiles } from "./files";
import { ResultsTable } from "./ResultsTable";
import { groupFiles, type Known } from "./table";

/** How many unreadable files are listed by name before the rest are only counted. */
const REFUSED_SHOWN = 20;

const NOTHING: OpenedFiles = { files: [], refused: [] };

const carriesFiles = (e: DragEvent) => e.dataTransfer?.types.includes("Files") ?? false;

/**
 * Opens the files pupils handed in and shows them as tables. The files are
 * read here and kept only as long as the page is open.
 */
export function CollectResults({ known }: { known: readonly Known[] }) {
  const [opened, setOpened] = useState<OpenedFiles>(NOTHING);
  const [over, setOver] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  const chooser = useRef<HTMLButtonElement>(null);
  /** What is open now, for files that are added while others are still being read. */
  const latest = useRef(opened);
  const queue = useRef<Promise<void>>(Promise.resolve());
  const groups = useMemo(() => groupFiles(opened.files, known), [opened.files, known]);

  const put = (next: OpenedFiles) => {
    latest.current = next;
    setOpened(next);
  };
  const add = (picked: readonly File[]) => {
    if (picked.length === 0) return;
    queue.current = queue.current.then(async () => {
      const more = await openFiles(picked, latest.current.files);
      // Only what was wrong with the last choice is listed: earlier files have been seen to.
      put({ files: [...latest.current.files, ...more.files], refused: more.refused });
    });
  };

  const clear = () => {
    put(NOTHING);
    // The button that was pressed goes with the table.
    chooser.current?.focus();
  };

  // A file dropped beside the box would open in place of this page, and the table would be gone.
  useEffect(() => {
    const stay = (e: DragEvent) => {
      if (carriesFiles(e)) e.preventDefault();
    };
    window.addEventListener("dragover", stay);
    window.addEventListener("drop", stay);
    return () => {
      window.removeEventListener("dragover", stay);
      window.removeEventListener("drop", stay);
    };
  }, []);

  const { files, refused } = opened;
  return (
    <div className="flex flex-col gap-6">
      <div
        data-drop
        onDragOver={(e) => {
          e.preventDefault();
          setOver(true);
        }}
        onDragLeave={() => setOver(false)}
        onDrop={(e) => {
          e.preventDefault();
          setOver(false);
          add([...e.dataTransfer.files]);
        }}
        className={`rounded-theme border-2 border-dashed p-6 ${over ? "border-main bg-surface" : "border-line"}`}
      >
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
          <Button ref={chooser} variant="primary" onClick={() => input.current?.click()}>
            <FolderOpen aria-hidden size={16} />
            Choose files
          </Button>
          <p className="text-sub">or drop them here, all at once</p>
        </div>
        <input
          ref={input}
          type="file"
          multiple
          accept="application/json,.json"
          tabIndex={-1}
          aria-hidden
          className="sr-only"
          onChange={(e) => {
            add([...(e.target.files ?? [])]);
            e.target.value = ""; // Choosing the same files again must open them again.
          }}
        />
        <p className="mt-4 max-w-2xl text-sm text-sub">
          The files are read in this browser and sent nowhere. They are not stored: when you close this page the table is gone, so
          keep the files.
        </p>
      </div>

      <div role="status">
        {files.length > 0 && <p className="text-text">{plural(files.length, "file")} open.</p>}
        {refused.length > 0 && (
          <div className="mt-2 rounded-theme border border-error px-4 py-3 text-sm">
            <p className="text-text">{refused.length === 1 ? "This file could not be used:" : "These files could not be used:"}</p>
            <ul className="mt-1.5 space-y-1">
              {refused.slice(0, REFUSED_SHOWN).map((file, i) => (
                <li key={i} className="text-sub">
                  <span className="break-all font-mono text-text">{file.name}</span> {file.reason}
                </li>
              ))}
              {refused.length > REFUSED_SHOWN && <li className="text-sub">and {refused.length - REFUSED_SHOWN} more.</li>}
            </ul>
          </div>
        )}
      </div>

      {groups.map((group) => (
        <ResultsTable key={group.id} group={group} />
      ))}
      {files.length > 0 && (
        <p className="max-w-2xl text-sm text-sub">
          These files are not proof: a pupil who knows how can change one. The minutes are the time spent typing in the lessons.
        </p>
      )}
      {(files.length > 0 || refused.length > 0) && (
        <div>
          <Button variant="ghost" onClick={clear}>
            Clear the table
          </Button>
        </div>
      )}
    </div>
  );
}
