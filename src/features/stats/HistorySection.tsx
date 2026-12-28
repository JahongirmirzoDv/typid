"use client";

import { ArrowDown, ArrowUp, ArrowUpDown, ChartLine, ChevronLeft, ChevronRight, Download, Trash2, Undo2 } from "lucide-react";
import { Fragment, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { resultsFileName } from "@/features/settings/csv";
import { formatDuration } from "@/features/test/config";
import { withoutMistakes } from "@/features/test/chart";
import { RunChart } from "@/features/test/RunChart";
import { localDay, type ResultRow } from "@/store/db";
import { Button, Dialog, Segmented, toast } from "@/ui";
import { useWidth } from "./charts/parts";
import { formatDateTime, kindLabel, modeLabel, percent } from "./format";
import {
  DEFAULT_SORT,
  accuracyIn,
  ariaSort,
  filterByKind,
  historyCsv,
  nextSort,
  paginate,
  sortResults,
  type KindFilter,
  type Sort,
  type SortKey,
} from "./history";
import { CardButton, ControlFrame, Empty, Section } from "./Section";
import type { StatsData } from "./useStatsData";

const KIND_OPTIONS: readonly { value: KindFilter; label: string }[] = [
  { value: "all", label: "All" },
  { value: "test", label: "Tests" },
  { value: "lesson", label: "Lessons" },
  { value: "practice", label: "Practice" },
  { value: "recall", label: "Recall" },
  { value: "game", label: "Games" },
  { value: "vim", label: "Vim" },
];

const COLUMNS: readonly { key: SortKey; label: string; numeric?: boolean }[] = [
  { key: "at", label: "Date" },
  { key: "kind", label: "Kind" },
  { key: "mode", label: "Mode" },
  { key: "wpm", label: "Speed", numeric: true },
  { key: "raw", label: "Raw", numeric: true },
  { key: "accuracy", label: "Accuracy", numeric: true },
  { key: "consistency", label: "Consistency", numeric: true },
  { key: "durationMs", label: "Time", numeric: true },
];

/** How long a deleted result can be brought back, in milliseconds. */
const UNDO_MS = 7000;

const ICON_BUTTON =
  "grid h-8 w-8 place-items-center rounded-theme text-sub hover:bg-surface-2 hover:text-text disabled:cursor-not-allowed disabled:opacity-40 disabled:hover:bg-transparent";

function saveFile(name: string, text: string): void {
  const url = URL.createObjectURL(new Blob([text], { type: "text/csv;charset=utf-8" }));
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  document.body.append(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

/** What a result is called in a button's name: "test from 26 Dec 2026, 14:05". */
function nameOf(row: ResultRow): string {
  const what = row.kind === "vim" ? "Vim round" : kindLabel(row.kind).toLowerCase();
  return `${what} from ${formatDateTime(row.at)}`;
}

/**
 * Every saved result: sortable, filtered by kind, in pages, with a CSV export.
 * A result can be deleted: the learner is asked first, in words that say what
 * goes with it and what stays, and can undo it for a few seconds afterwards.
 */
export function HistorySection({ data }: { data: StatsData }) {
  const { results, removeResult, restoreResult } = data;
  const [kind, setKind] = useState<KindFilter>("all");
  const [sort, setSort] = useState<Sort>(DEFAULT_SORT);
  const [page, setPage] = useState(1);
  const [open, setOpen] = useState<string | null>(null);
  /** The result the learner is being asked about, while the question is open. */
  const [asking, setAsking] = useState<ResultRow | null>(null);
  const [undo, setUndo] = useState<ResultRow | null>(null);

  const timer = useRef<number | null>(null);
  const undoRef = useRef<HTMLButtonElement>(null);
  const regionRef = useRef<HTMLDivElement | null>(null);
  const [measureRegion, regionWidth] = useWidth<HTMLDivElement>();
  // One element, two uses: focus goes here after an undo, and the row charts take its width.
  const setRegion = useCallback(
    (el: HTMLDivElement | null) => {
      regionRef.current = el;
      measureRegion(el);
    },
    [measureRegion],
  );

  const sorted = useMemo(() => sortResults(filterByKind(results, kind), sort), [results, kind, sort]);
  const shown = paginate(sorted, page);

  const stopTimer = () => {
    if (timer.current !== null) window.clearTimeout(timer.current);
    timer.current = null;
  };
  useEffect(() => stopTimer, []);

  // The deleted row took the focus with it: hand it to Undo, where the next key press is most useful.
  useEffect(() => {
    if (undo) undoRef.current?.focus();
  }, [undo]);

  const leaveUndo = () => {
    if (document.activeElement === undoRef.current) regionRef.current?.focus();
    setUndo(null);
  };

  const remove = async (row: ResultRow) => {
    try {
      await removeResult(row);
    } catch {
      toast("That result could not be deleted. Try again.", "error");
      return;
    }
    stopTimer();
    setUndo(row);
    timer.current = window.setTimeout(leaveUndo, UNDO_MS);
  };

  /** The learner said yes. */
  const confirmDelete = () => {
    const row = asking;
    setAsking(null);
    if (row) void remove(row);
  };

  const restore = async () => {
    if (!undo) return;
    const row = undo;
    stopTimer();
    leaveUndo();
    try {
      await restoreResult(row);
    } catch {
      toast("That result could not be put back.", "error");
    }
  };

  const exportCsv = () => {
    saveFile(resultsFileName(localDay(Date.now())), historyCsv(sorted));
    toast(`Saved ${sorted.length} ${sorted.length === 1 ? "result" : "results"} as a CSV file.`, "success");
  };

  const none = results.length === 0;

  return (
    <Section
      id="history"
      title="History"
      lead="Every result saved in this browser. Choose a column heading to sort by it."
      actions={
        !none && (
          <CardButton onClick={exportCsv} disabled={sorted.length === 0}>
            <Download aria-hidden size={16} />
            Export CSV
          </CardButton>
        )
      }
    >
      {/* Always in the page, so a screen reader hears it when a result is deleted. */}
      <div role="status" className={undo ? "mb-4 flex flex-wrap items-center justify-between gap-3 rounded-theme border border-line px-4 py-2.5 text-sm" : "sr-only"}>
        {undo && (
          <>
            <span className="text-text">Deleted the {nameOf(undo)}.</span>
            <CardButton ref={undoRef} onClick={restore}>
              <Undo2 aria-hidden size={16} />
              Undo
            </CardButton>
          </>
        )}
      </div>

      <Dialog open={asking !== null} onClose={() => setAsking(null)} title="Delete this result?">
        {asking && (
          <div className="space-y-3 text-sm text-sub">
            <p>
              <span className="text-text">The {nameOf(asking)}</span> is taken out of your history. That day&apos;s typing
              time and number of runs go down with it.
            </p>
            <p>
              Your points and your streak stay as they are: you earned them. Your keys keep what they learned from this
              run. You can undo this for a few seconds.
            </p>
          </div>
        )}
        <div className="mt-6 flex flex-wrap justify-end gap-2">
          <Button variant="ghost" onClick={() => setAsking(null)}>
            Cancel
          </Button>
          <Button variant="danger" onClick={confirmDelete}>
            Delete result
          </Button>
        </div>
      </Dialog>

      {none ? (
        <Empty title="No results yet">Every test, lesson, practice run and game you finish is listed here.</Empty>
      ) : (
        <>
          <div className="mb-4">
            <ControlFrame>
              <Segmented
                label="Kind of result"
                value={kind}
                options={KIND_OPTIONS}
                onChange={(k) => {
                  setKind(k);
                  setPage(1);
                }}
                size="sm"
              />
            </ControlFrame>
          </div>

          <div
            ref={setRegion}
            tabIndex={-1}
            className="relative overflow-x-auto rounded"
          >
            <table className="w-full min-w-[46rem] text-left text-sm">
              <thead>
                <tr>
                  {COLUMNS.map((c) => {
                    const on = sort.key === c.key;
                    const Arrow = !on ? ArrowUpDown : sort.dir === "asc" ? ArrowUp : ArrowDown;
                    return (
                      <th key={c.key} scope="col" aria-sort={ariaSort(sort, c.key)} className={`py-2 pr-4 font-normal ${c.numeric ? "text-right" : ""}`}>
                        <button
                          type="button"
                          onClick={() => {
                            setSort(nextSort(sort, c.key));
                            setPage(1);
                          }}
                          className={`inline-flex items-center gap-1 rounded hover:text-text ${on ? "text-text" : "text-sub"}`}
                        >
                          {c.label}
                          <Arrow aria-hidden size={13} className={on ? "text-main" : "opacity-50"} />
                        </button>
                      </th>
                    );
                  })}
                  <th scope="col" className="py-2 font-normal">
                    <span className="sr-only">Actions</span>
                  </th>
                </tr>
              </thead>
              <tbody>
                {shown.rows.length === 0 && (
                  <tr className="border-t border-line">
                    <td colSpan={COLUMNS.length + 1} className="py-6 text-center text-sub">
                      No results of this kind yet.
                    </td>
                  </tr>
                )}
                {shown.rows.map((r) => {
                  const mode = modeLabel(r.kind, r.mode);
                  const chart = r.seconds && r.seconds.wpm.length > 0 ? r.seconds : null;
                  const expanded = open === r.id && chart !== null;
                  const accuracy = accuracyIn(r);
                  return (
                    <Fragment key={r.id}>
                      <tr className="border-t border-line">
                        <td className="whitespace-nowrap py-1.5 pr-4 font-mono tabular-nums text-sub">{formatDateTime(r.at)}</td>
                        <td className="py-1.5 pr-4 text-text">{kindLabel(r.kind)}</td>
                        <td className="max-w-[14rem] truncate py-1.5 pr-4 font-mono text-text" title={mode}>
                          {mode}
                          {r.failed && <span className="ml-2 font-sans text-xs text-sub">ended early</span>}
                        </td>
                        <td className="py-1.5 pr-4 text-right font-mono tabular-nums text-text">{Math.round(r.wpm)}</td>
                        <td className="py-1.5 pr-4 text-right font-mono tabular-nums text-sub">{Math.round(r.raw)}</td>
                        <td className="py-1.5 pr-4 text-right font-mono tabular-nums text-text">{accuracy === null ? "–" : percent(accuracy)}</td>
                        <td className="py-1.5 pr-4 text-right font-mono tabular-nums text-sub">
                          {r.consistency === null ? "–" : `${Math.round(r.consistency)}%`}
                        </td>
                        <td className="py-1.5 pr-4 text-right font-mono tabular-nums text-sub">{formatDuration(r.durationMs)}</td>
                        <td className="py-1">
                          <div className="flex justify-end gap-1">
                            {chart && (
                              <button
                                type="button"
                                aria-expanded={expanded}
                                aria-label={`${expanded ? "Hide" : "Show"} the chart of the ${nameOf(r)}`}
                                title={expanded ? "Hide the chart" : "Show the chart"}
                                onClick={() => setOpen(expanded ? null : r.id)}
                                className={`${ICON_BUTTON} ${expanded ? "bg-surface-2 text-main" : ""}`}
                              >
                                <ChartLine aria-hidden size={16} />
                              </button>
                            )}
                            <button
                              type="button"
                              aria-label={`Delete the ${nameOf(r)}`}
                              title="Delete"
                              onClick={() => setAsking(r)}
                              className={`${ICON_BUTTON} hover:text-error`}
                            >
                              <Trash2 aria-hidden size={16} />
                            </button>
                          </div>
                        </td>
                      </tr>
                      {expanded && chart && (
                        <tr>
                          <td colSpan={COLUMNS.length + 1} className="pb-5 pt-1">
                            {/* The table may be wider than the card; the chart stays as wide as what is on screen. */}
                            <div className="sticky left-0" style={{ width: Math.min(768, regionWidth) }}>
                              <RunChart seconds={accuracy === null ? withoutMistakes(chart) : chart} surface="surface" />
                            </div>
                          </td>
                        </tr>
                      )}
                    </Fragment>
                  );
                })}
              </tbody>
            </table>
          </div>

          <div className="mt-4 flex flex-wrap items-center justify-between gap-3 text-sm text-sub">
            <p aria-live="polite">
              <span className="font-mono tabular-nums text-text">
                {shown.from}–{shown.to}
              </span>{" "}
              of <span className="font-mono tabular-nums text-text">{shown.total}</span>
            </p>
            {shown.pages > 1 && (
              <nav aria-label="Pages of results" className="flex items-center gap-2">
                <button type="button" aria-label="Previous page" disabled={shown.page <= 1} onClick={() => setPage(shown.page - 1)} className={ICON_BUTTON}>
                  <ChevronLeft aria-hidden size={18} />
                </button>
                <span className="font-mono tabular-nums">
                  {shown.page} / {shown.pages}
                </span>
                <button type="button" aria-label="Next page" disabled={shown.page >= shown.pages} onClick={() => setPage(shown.page + 1)} className={ICON_BUTTON}>
                  <ChevronRight aria-hidden size={18} />
                </button>
              </nav>
            )}
          </div>
        </>
      )}
    </Section>
  );
}
