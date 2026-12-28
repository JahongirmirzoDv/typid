/**
 * Draws a text into the page directly, so that a key is on the screen before the next one comes. A line is built again
 * only when something about it has changed. Looks: box.css. What is where: picture.ts.
 */
import { rowOf, selectionOn, windowOf, type Look, type Range } from "./picture";

interface Line {
  el: HTMLElement;
  num: HTMLElement;
  code: HTMLElement;
  /** Everything the line was drawn from, as a text. */
  drawn: string;
}

const prefixed = (names: string) => names.replace(/\S+/g, "vb-$&");

export class TextSurface {
  private readonly rows: Line[] = [];
  private matches: Look["matches"] = null;
  private found = new Map<string, readonly Range[]>();

  constructor(private readonly host: HTMLElement) {
    host.replaceChildren();
  }

  /** Returns how many lines were touched. */
  draw(look: Look): number {
    if (look.matches !== this.matches) {
      this.matches = look.matches;
      this.found = new Map();
    }
    const matches = look.matches ? (line: string) => this.matchesOf(line) : null;
    const [from, to] = windowOf(look);
    const numbered = look.lines.length > 1;

    let touched = 0;
    for (let line = from; line < to; line++) {
      const row = (this.rows[line - from] ??= this.add());
      const drawn = signature(look, line, numbered) + (matches ? matches(look.lines[line]).join(";") : "");
      if (row.drawn === drawn) continue;
      row.drawn = drawn;
      touched++;
      const { cls, number, spans } = rowOf({ ...look, matches }, line);
      row.el.className = `vb-row ${prefixed(cls)}`;
      row.num.textContent = numbered ? String(number) : "";
      row.code.replaceChildren(
        ...spans.map(({ text, cls: marks }) => {
          if (marks === "") return document.createTextNode(text);
          const span = document.createElement("span");
          span.className = prefixed(marks);
          span.textContent = text;
          return span;
        }),
      );
    }
    for (const gone of this.rows.splice(Math.max(0, to - from))) gone.el.remove();
    this.host.dataset.above = String(from > 0);
    this.host.dataset.below = String(to < look.lines.length);
    return touched;
  }

  private matchesOf(line: string): readonly Range[] {
    let found = this.found.get(line);
    if (!found) this.found.set(line, (found = this.matches?.(line) ?? []));
    return found;
  }

  private add(): Line {
    const el = document.createElement("div");
    const num = document.createElement("span");
    num.className = "vb-num";
    const code = document.createElement("span");
    code.className = "vb-code";
    el.append(num, code);
    this.host.append(el);
    return { el, num, code, drawn: "\0" };
  }
}

/** Two lines with the same signature look the same. */
function signature({ lines, cursor, target, spaces, selection, compared, goneAtEnd }: Look, line: number, numbered: boolean): string {
  const text = lines[line];
  let of = numbered ? `${line}` : "";
  if (cursor?.line === line) of += `c${cursor.col}${cursor.shape}`;
  if (target?.line === line) of += `t${target.col}`;
  for (const gap of spaces ?? []) if (gap.line === line) of += `d${gap.col},${gap.n}`;
  if (selection) of += `s${selectionOn(selection, line, text.length) ?? ""}`;
  const goal = compared?.[line];
  if (goal) of += `g${goal.isNew}${goal.gone}${goal.ranges.join(";")}${line === lines.length - 1 ? goneAtEnd : ""}`;
  return `${of}|${text}|`;
}
