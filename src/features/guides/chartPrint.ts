/**
 * Print styles for the finger chart. The chart page puts them in a <style>
 * element of its own, so they apply only while that page is open: they turn
 * the paper to landscape and swap the theme for dark ink on white.
 */
import { themeById } from "@/content/themes";

/** The class of the element that wraps everything the chart prints. */
export const CHART_SHEET_CLASS = "chart-sheet";

/** The whole print stylesheet as text. */
export function chartPrintCss(): string {
  // Paper is the light theme: its finger colours are made to be seen on a light background.
  const fingers = themeById("paper").fingers;
  return `
@media print {
  @page { size: landscape; margin: 9mm; }
  html, body { background: #fff !important; }
  #main { max-width: none !important; padding: 0 !important; }
  .${CHART_SHEET_CLASS} {
    --bg: #fff;
    --surface: #fff;
    --surface-2: #e2e2e2;
    --line: #777;
    --text: #111;
    --sub: #444;
    --main: #111;
    --on-main: #fff;
    --finger-1: ${fingers.pinky};
    --finger-2: ${fingers.ring};
    --finger-3: ${fingers.middle};
    --finger-4: ${fingers.index};
    --finger-thumb: ${fingers.thumb};
    color: #111;
  }
  .${CHART_SHEET_CLASS} [data-code]:not(:has(> svg)) { outline: 0.25mm solid #777; outline-offset: -0.25mm; }
  .${CHART_SHEET_CLASS} [data-code] > svg path { stroke: #777; stroke-width: 1px; vector-effect: non-scaling-stroke; }
}
`;
}
