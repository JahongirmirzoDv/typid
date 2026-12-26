"use client";

import { Printer } from "lucide-react";
import { getLayout } from "@/content/layouts";
import type { Layout } from "@/content/types";
import { FingerLegend, Hands, KeyboardVisual } from "@/features/learn/visuals";
import { useHydrated } from "@/lib/useHydrated";
import { useSettings } from "@/store/settings";
import { Button, PageHeader } from "@/ui";
import { CHART_SHEET_CLASS, chartPrintCss } from "./chartPrint";
import { TextLink } from "./Prose";

const PRINT_CSS = chartPrintCss();

function isApple(): boolean {
  if (typeof navigator === "undefined") return false;
  const nav = navigator as Navigator & { userAgentData?: { platform?: string } };
  return /mac|iphone|ipad|ipod/i.test(nav.userAgentData?.platform || nav.platform || "");
}

interface Look {
  layout: Layout;
  shape: "ansi" | "iso";
  legends: "mac" | "pc";
  sixWithLeft: boolean;
}

/**
 * The learner's keyboard settings. Stored settings arrive after the page has
 * hydrated; until then this is the default keyboard, which is also what the
 * prerendered page shows.
 */
function useKeyboardLook(): Look {
  const hydrated = useHydrated();
  const layoutId = useSettings((s) => s.layout);
  const shape = useSettings((s) => s.shape);
  const legends = useSettings((s) => s.legends);
  const six = useSettings((s) => s.sixFinger);
  return {
    // A saved layout this version does not know falls back to QWERTY.
    layout: getLayout(layoutId) ?? getLayout("qwerty"),
    shape,
    legends: legends === "auto" ? (hydrated && isApple() ? "mac" : "pc") : legends,
    sixWithLeft: six === "left",
  };
}

/** A line to write on, for the printed sheet. */
function WriteLine({ label }: { label: string }) {
  return (
    <p className="flex items-end gap-2 text-sm text-sub">
      {label}
      <span aria-hidden className="h-5 flex-1 border-b border-line" />
    </p>
  );
}

/**
 * The finger chart: the keyboard coloured by finger with the hands beside it,
 * and a blank keyboard to fill in by hand. On paper the two fit one landscape
 * page, each keyboard on the left with its notes on the right.
 */
export function ChartPage() {
  const { layout, shape, legends, sixWithLeft } = useKeyboardLook();
  // On paper: the keyboard, then a narrow column for the legend, the hands or the lines to write on.
  const row = "grid gap-6 print:grid-cols-[minmax(0,1fr)_62mm] print:items-center print:gap-[6mm]";

  return (
    <div className={`${CHART_SHEET_CLASS} pb-16 print:pb-0`}>
      {/* In place, not in <head>: it goes away with the page, so no other page prints in landscape. */}
      <style>{PRINT_CSS}</style>

      <div className="no-print">
        <PageHeader
          title="Finger chart"
          lead="Which finger presses each key. Print it and keep it beside your screen, not beside your keyboard."
        >
          <Button variant="primary" onClick={() => window.print()}>
            <Printer aria-hidden className="size-4" />
            Print
          </Button>
        </PageHeader>
      </div>

      <div className="space-y-14 print:space-y-[7mm]">
        <section aria-labelledby="chart-fingers">
          <h2 id="chart-fingers" className="text-lg font-semibold tracking-tight text-text print:text-base">
            <span className="hidden print:inline">Typid finger chart: </span>
            {layout.name} layout
          </h2>
          <p className="no-print mt-1 max-w-2xl text-sub">
            Each colour is one finger, the same on both hands. Rest your fingers on the home row and feel for the bumps
            on the two keys under your index fingers.
          </p>
          <div className={`mt-5 print:mt-[3mm] ${row}`}>
            <KeyboardVisual
              layout={layout}
              shape={shape}
              legends={legends}
              fingerColors
              size="lg"
              label={`${layout.name} keyboard, coloured by finger`}
            />
            <div className="flex flex-col gap-5 sm:flex-row sm:items-center sm:gap-10 print:flex-col print:items-start print:gap-[5mm]">
              <div>
                <FingerLegend className="print:flex-col print:items-start print:gap-y-[1.5mm] print:text-[11pt]" />
                {sixWithLeft && (
                  <p className="mt-2 text-sm text-sub">Your setting: 6 is typed with the left index finger.</p>
                )}
              </div>
              {/* On paper the hands are too small for names; the legend above them names the colours. */}
              <Hands labels size="md" className="print:hidden" />
              <Hands size="md" className="hidden print:block" />
            </div>
          </div>
        </section>

        <section aria-labelledby="chart-blank" className="print:break-inside-avoid">
          <h2 id="chart-blank" className="text-lg font-semibold tracking-tight text-text print:text-base">
            Fill it in from memory
          </h2>
          <p className="no-print mt-1 max-w-2xl text-sub">
            A blank keyboard for the same sheet of paper. Write each letter on its key without looking, then colour
            the keys to match your fingers. The bumps mark the two keys your index fingers rest on.
          </p>
          <div className={`mt-5 print:mt-[3mm] ${row}`}>
            <KeyboardVisual layout={layout} shape={shape} legends={legends} blank size="lg" label="Blank keyboard to fill in" />
            <div className="hidden space-y-[6mm] print:block">
              <WriteLine label="Name" />
              <WriteLine label="Date" />
              <p className="text-[10pt] leading-snug text-sub">
                Write each letter on its key without looking. Then colour every key to match its finger.
              </p>
            </div>
          </div>
        </section>
      </div>

      <p className="no-print mt-12 max-w-2xl text-sm leading-6 text-sub">
        The chart follows your keyboard settings: the layout, the shape and the key labels. You can change them in the{" "}
        <TextLink href="/settings/">settings</TextLink>. To test yourself on screen instead, try{" "}
        <TextLink href="/recall/">Recall</TextLink>.
      </p>
    </div>
  );
}
