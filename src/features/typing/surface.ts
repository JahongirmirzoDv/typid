import type { TypingSession } from "@/engine/session";
import type { Update } from "@/engine/types";
import { letterModel } from "./model";

export interface SurfaceOptions {
  /** How many lines of text are visible at once. */
  lines: number;
  /** Hide every sign of a mistake. */
  blind: boolean;
  caret: "line" | "block" | "outline" | "underline";
}

const STATE_CLASS: Record<string, string> = {
  pending: "ty-letter",
  correct: "ty-letter ty-correct",
  incorrect: "ty-letter ty-incorrect",
  extra: "ty-letter ty-extra",
  mark: "ty-letter ty-mark",
};

/**
 * The furthest along its row a line of code may start: where twelve characters
 * still fit after it, or the middle of the row where the row is too narrow for
 * that. A row wider than 24 characters (a tablet, a desktop) therefore shows
 * every indent as it is until a line would be left with no room, and a phone's
 * row holds deep lines at its middle. Either way the first character is in view.
 */
const MAX_INDENT = "max(50%, 100% - 12ch)";

/**
 * Draws a session's words and caret and keeps them in step with the session.
 *
 * This is deliberately plain DOM code. A keystroke changes one word and moves
 * the caret; doing that directly costs a handful of DOM writes and one layout
 * read, where a React re-render of the word list would cost far more and add
 * latency the typist can feel.
 */
export class TypingSurface {
  private view: HTMLDivElement;
  private wordsEl: HTMLDivElement;
  private caret: HTMLDivElement;
  private wordEls: HTMLElement[] = [];
  /** The height of one row in pixels, fractions included. */
  private lineHeight = 0;
  /** How far the words are moved up, in pixels. */
  private scrolled = 0;
  /** Where the caret was last put. */
  private caretAt = "";
  private observer: ResizeObserver | null = null;

  constructor(
    private mount: HTMLElement,
    private session: TypingSession,
    private options: SurfaceOptions,
  ) {
    this.view = document.createElement("div");
    this.view.className = "ty-view";
    this.wordsEl = document.createElement("div");
    this.wordsEl.className = "ty-words";
    this.caret = document.createElement("div");
    this.caret.className = "ty-caret";
    this.caret.dataset.style = options.caret;
    this.wordsEl.append(this.caret);
    this.view.append(this.wordsEl);
    mount.replaceChildren(this.view);

    this.appendWords(0);
    this.layout();

    if (typeof ResizeObserver !== "undefined") {
      this.observer = new ResizeObserver(() => this.layout());
      this.observer.observe(mount);
      // A change of font or text size moves every letter but leaves the mount's box alone.
      // The first word's own size changes with either, unless it is too long for a row: then it
      // is as wide as the row in any font. Its first letter is never taken away and has the font's size.
      const first = this.wordEls[0];
      if (first) this.observer.observe(first);
      if (first?.firstElementChild) this.observer.observe(first.firstElementChild);
    }
    // Web fonts change every letter's width when they arrive.
    void document.fonts?.ready.then(() => this.layout());
  }

  /** Applies the result of one input: redraw what changed, then move the caret. */
  update(u: Update): void {
    if (u.appended > 0) this.appendWords(this.wordEls.length);
    for (const i of u.dirty) this.drawWord(i);
    this.placeCaret();
    if (u.blocked) this.flashBlocked();
  }

  setOptions(options: Partial<SurfaceOptions>): void {
    const lines = this.options.lines;
    const blind = this.options.blind;
    this.options = { ...this.options, ...options };
    this.caret.dataset.style = this.options.caret;
    if (this.options.blind !== blind) for (let i = 0; i <= this.session.wordIndex; i++) this.drawWord(i);
    if (this.options.lines !== lines || this.options.blind !== blind) this.layout();
  }

  /** Re-measures line height and re-places the caret (after resize or font load). */
  layout(): void {
    const first = this.wordEls[0];
    if (!first) return;
    // Measured exactly: a row is seldom a whole number of pixels (44.8px at the default size),
    // and a rounded height would move the text a little further off the rows with every line.
    // One letter is one row tall, where a word too long for a row is taller.
    this.lineHeight = (first.firstElementChild ?? first).getBoundingClientRect().height || this.lineHeight;
    if (this.lineHeight > 0) this.view.style.height = `${this.lineHeight * this.options.lines}px`;
    this.placeCaret(true);
  }

  destroy(): void {
    this.observer?.disconnect();
    this.mount.replaceChildren();
  }

  private appendWords(from: number): void {
    const frag = document.createDocumentFragment();
    for (let i = from; i < this.session.words.length; i++) {
      const w = this.session.words[i];
      const el = document.createElement("span");
      el.className = "ty-word";
      // A code line starts as far in as its indent, after the gap every word has, but never
      // past MAX_INDENT: on a phone a deep indent is wider than the row itself. The browser
      // works this out in its own layout, so nothing is measured here.
      if (w.indent > 0) el.style.marginLeft = `min(0.3em + ${w.indent}ch, ${MAX_INDENT})`;
      this.wordEls[i] = el;
      this.fill(el, i);
      frag.append(el);
      if (w.sep === "\n") {
        const br = document.createElement("span");
        br.className = "ty-break";
        frag.append(br);
      }
    }
    // The caret stays the last child so it paints above the words.
    this.wordsEl.insertBefore(frag, this.caret);
  }

  private drawWord(i: number): void {
    const el = this.wordEls[i];
    if (el) this.fill(el, i);
  }

  private fill(el: HTMLElement, i: number): void {
    const model = letterModel(this.session.words[i], this.options.blind);
    const kids = el.children;
    // Reuse letter elements where possible; add or remove only the difference.
    while (kids.length > model.letters.length) el.lastElementChild!.remove();
    for (let k = 0; k < model.letters.length; k++) {
      const l = model.letters[k];
      let span = kids[k] as HTMLElement | undefined;
      if (!span) {
        span = document.createElement("span");
        el.append(span);
      }
      const cls = STATE_CLASS[l.state];
      if (span.className !== cls) span.className = cls;
      if (span.textContent !== l.text) span.textContent = l.text;
    }
    el.dataset.typeable = String(model.typeable);
    el.classList.toggle("ty-word-error", model.error);
  }

  private placeCaret(instant = false): void {
    const i = this.session.wordIndex;
    const el = this.wordEls[i];
    const w = this.session.words[i];
    if (!el || !w) return;

    const typeable = Number(el.dataset.typeable ?? el.children.length);
    const pos = Math.min(w.typed.length, typeable);
    // The caret goes before the letter to type, or after the last one. Its row comes from
    // that letter and not from the word: a word too long for a row carries on along the next.
    const letter = el.children[pos < typeable ? pos : typeable - 1] as HTMLElement | undefined;
    const x = !letter ? el.offsetLeft : pos < typeable ? letter.offsetLeft : letter.offsetLeft + letter.offsetWidth;
    const y = letter ? letter.offsetTop : el.offsetTop;

    const at = `translate3d(${x}px, ${y}px, 0)`;
    // A layout that leaves the caret where it is must not cut short a glide already under way.
    const jump = instant && at !== this.caretAt;
    this.caretAt = at;
    if (jump) this.caret.style.transition = "none";
    this.caret.style.transform = at;
    if (jump) {
      // Force the instant move to apply before transitions are restored.
      void this.caret.offsetWidth;
      this.caret.style.transition = "";
    }

    if (this.lineHeight > 0) {
      const line = Math.round(y / this.lineHeight);
      // Keep the line being typed on the second visible row, like a page that scrolls ahead.
      const keep = Math.min(1, this.options.lines - 1);
      const scroll = Math.max(0, line - keep) * this.lineHeight;
      if (scroll !== this.scrolled) {
        this.scrolled = scroll;
        this.wordsEl.style.transform = `translateY(${-scroll}px)`;
      }
    }
  }

  private flashBlocked(): void {
    const el = this.wordEls[this.session.wordIndex];
    const w = this.session.words[this.session.wordIndex];
    if (!el || !w) return;
    const target = (el.children[Math.min(w.typed.length, el.children.length - 1)] ?? el) as HTMLElement;
    target.classList.remove("ty-blocked");
    void target.offsetWidth;
    target.classList.add("ty-blocked");
    window.setTimeout(() => target.classList.remove("ty-blocked"), 200);
  }
}
