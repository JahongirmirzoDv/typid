import {
  DEFAULT_OPTIONS,
  type KeyMeta,
  type LogEvent,
  type SessionOptions,
  type SessionRecord,
  type SessionStatus,
  type Token,
  type Update,
  type WordSource,
  type WordState,
} from "./types";

/** Words fetched up front from a stream, and the size of each later top-up. */
const BATCH = 100;
/** Fetch more once fewer than this many words remain ahead of the typist. */
const LOW_WATER = 50;

const IGNORED: Update = { accepted: false, dirty: [], appended: 0, blocked: false, ended: null };

function toWord(t: Token): WordState {
  return { target: t.text, typed: "", sep: t.sep, indent: t.indent ?? 0, committed: false, sepTyped: false };
}

/**
 * One run of typing: a list of words, the typist's position in it, and an
 * append-only log of everything that happened.
 *
 * The session never reads a clock. Every method takes the time of the event,
 * so the same inputs always produce the same log.
 */
export class TypingSession {
  readonly options: SessionOptions;
  readonly words: WordState[] = [];
  readonly log: LogEvent[] = [];
  wordIndex = 0;
  status: SessionStatus = "idle";
  startedAt: number | null = null;
  endedAt: number | null = null;

  private source: WordSource | null = null;
  /** Positions ("word:pos") that have already been attempted once. */
  private attempted = new Set<string>();

  constructor(input: Token[] | WordSource, options: Partial<SessionOptions> = {}) {
    const merged = { ...DEFAULT_OPTIONS, ...options };
    // A word that cannot be left until it is right must be fixable, so stop-on-word never runs with backspace off.
    if (merged.onError === "stopWord" && merged.backspace === "off") merged.backspace = "currentWord";
    this.options = merged;
    const end = this.options.end;

    if (Array.isArray(input)) {
      const list = end.kind === "words" ? input.slice(0, end.count) : input;
      for (const t of list) this.words.push(toWord(t));
    } else if (end.kind === "words") {
      for (const t of input.next(end.count)) this.words.push(toWord(t));
    } else {
      this.source = input;
      for (const t of input.next(BATCH)) this.words.push(toWord(t));
    }

    // A fixed list ends on its last word, which therefore has nothing after it.
    if (!this.source && this.words.length > 0) this.words[this.words.length - 1].sep = "";
  }

  /** The character the typist should press next, or `null` when the session is over. */
  expected(): string | null {
    if (this.status === "finished" || this.status === "failed") return null;
    const w = this.words[this.wordIndex];
    if (!w) return null;
    if (w.typed.length < w.target.length) return w.target[w.typed.length];
    return w.sep === "" ? null : w.sep;
  }

  /** Types one character. Space and "\n" submit the current word. */
  input(ch: string, t: number, meta?: KeyMeta): Update {
    if (this.status === "finished" || this.status === "failed") return IGNORED;
    const w = this.words[this.wordIndex];
    if (!w) return IGNORED;
    if (ch === " " || ch === "\n") return this.separator(ch, t, meta);
    // One key is one place in the word, also for a character that JavaScript counts as two, such as an emoji.
    if (ch.length > 1) ch = "\uFFFD";

    this.start(t);
    const pos = w.typed.length;
    const expected = pos < w.target.length ? w.target[pos] : null;
    const first = this.firstAttempt(pos);

    if (this.options.onError === "stopLetter" && ch !== expected) {
      return this.block(ch, expected ?? (w.sep || " "), t, first, meta);
    }
    if (expected === null && pos - w.target.length >= this.options.maxExtra) return IGNORED;

    const correct = ch === expected;
    w.typed += ch;
    this.log.push({ type: "char", t, word: this.wordIndex, pos, typed: ch, expected, correct, first, target: w.target, meta });
    const update: Update = { accepted: true, dirty: [this.wordIndex], appended: 0, blocked: false, ended: null };

    if (!correct && this.options.fail === "anyError") return this.end(t, "failed", update);
    if (this.isLastWord() && w.typed === w.target) {
      w.committed = true;
      this.log.push({ type: "complete", t, word: this.wordIndex });
      return this.end(t, "finished", update);
    }
    return update;
  }

  /** Deletes one character, or the whole word when `word` is true. */
  backspace(t: number, word = false): Update {
    if (this.status !== "running" || this.options.backspace === "off") return IGNORED;
    const w = this.words[this.wordIndex];
    const dirty: number[] = [];

    if (w.typed.length === 0) {
      const prev = this.words[this.wordIndex - 1];
      const canReturn = this.options.backspace === "free" && prev && prev.typed !== prev.target;
      if (!canReturn) return IGNORED;
      dirty.push(this.wordIndex);
      this.wordIndex -= 1;
      prev.committed = false;
      prev.sepTyped = false;
      this.log.push({ type: "back", t, word: this.wordIndex });
      if (!word) return { accepted: true, dirty: [...dirty, this.wordIndex], appended: 0, blocked: false, ended: null };
    }

    const cur = this.words[this.wordIndex];
    const count = word ? cur.typed.length : Math.min(1, cur.typed.length);
    if (count > 0) {
      cur.typed = cur.typed.slice(0, cur.typed.length - count);
      this.log.push({ type: "delete", t, word: this.wordIndex, pos: cur.typed.length, count });
    }
    return { accepted: true, dirty: [...dirty, this.wordIndex], appended: 0, blocked: false, ended: null };
  }

  /** Call regularly while running; ends a timed session once its time is up. */
  tick(t: number): Update {
    const end = this.options.end;
    if (this.status !== "running" || end.kind !== "time" || this.startedAt === null) return IGNORED;
    const limit = this.startedAt + end.seconds * 1000;
    if (t < limit) return IGNORED;
    // End at the exact limit, not at whenever the timer happened to fire.
    return this.end(limit, "finished", { accepted: true, dirty: [], appended: 0, blocked: false, ended: null });
  }

  /** Ends the session by hand (zen mode, leaving a drill early). */
  finish(t: number): Update {
    if (this.status !== "running") return IGNORED;
    return this.end(t, "finished", { accepted: true, dirty: [], appended: 0, blocked: false, ended: null });
  }

  /** Milliseconds since the first keystroke, up to `t` or to the end if already over. */
  elapsed(t: number): number {
    if (this.startedAt === null) return 0;
    return Math.max(0, (this.endedAt ?? t) - this.startedAt);
  }

  /** A plain snapshot for the stats functions. Pass `now` to snapshot a running session. */
  record(now?: number): SessionRecord {
    return {
      words: this.words.map((w) => ({ ...w })),
      wordIndex: this.wordIndex,
      log: this.log.slice(),
      options: this.options,
      status: this.status,
      startedAt: this.startedAt,
      endedAt: this.endedAt ?? now ?? this.log.at(-1)?.t ?? null,
    };
  }

  private separator(ch: " " | "\n", t: number, meta?: KeyMeta): Update {
    const w = this.words[this.wordIndex];
    // A separator before any letter of the word is a stray key, not a mistake.
    if (w.typed.length === 0) return IGNORED;

    const pos = w.typed.length;
    const first = this.firstAttempt(pos);
    const complete = pos >= w.target.length;
    const wordCorrect = w.typed === w.target;
    const { onError } = this.options;

    if (onError === "stopLetter" && !complete) return this.block(ch, w.target[pos], t, first, meta);
    // The final word has no separator: either key submits it.
    if (w.sep !== "" && ch !== w.sep) return this.block(ch, w.sep, t, first, meta);
    // Refused for the word's typo, not for the key: at the end of a word the separator pressed is the one wanted.
    if (onError === "stopWord" && !wordCorrect) return this.block(ch, complete ? w.sep || ch : w.target[pos], t, first, meta);

    w.committed = true;
    w.sepTyped = true;
    this.log.push({
      type: "sep",
      t,
      word: this.wordIndex,
      typed: ch,
      correct: wordCorrect,
      missed: Math.max(0, w.target.length - pos),
      first,
      meta,
    });
    const update: Update = { accepted: true, dirty: [this.wordIndex], appended: 0, blocked: false, ended: null };

    if (!wordCorrect && this.options.fail !== "none") return this.end(t, "failed", update);
    if (this.isLastWord()) return this.end(t, "finished", update);

    this.wordIndex += 1;
    update.appended = this.topUp();
    if (this.wordIndex >= this.words.length) {
      // The source had nothing more to give, so the word just submitted was the last one.
      this.wordIndex -= 1;
      return this.end(t, "finished", update);
    }
    update.dirty.push(this.wordIndex);
    return update;
  }

  private block(typed: string, expected: string, t: number, first: boolean, meta?: KeyMeta): Update {
    this.start(t);
    const w = this.words[this.wordIndex];
    this.log.push({ type: "blocked", t, word: this.wordIndex, pos: w.typed.length, typed, expected, first, target: w.target, meta });
    const update: Update = { accepted: true, dirty: [], appended: 0, blocked: true, ended: null };
    if (this.options.fail === "anyError") return this.end(t, "failed", update);
    return update;
  }

  private start(t: number): void {
    if (this.status !== "idle") return;
    this.status = "running";
    this.startedAt = t;
  }

  private end(t: number, how: "finished" | "failed", update: Update): Update {
    this.status = how;
    this.endedAt = t;
    update.ended = how;
    return update;
  }

  /** True the first time it is asked about a position in the current word. */
  private firstAttempt(pos: number): boolean {
    const key = `${this.wordIndex}:${pos}`;
    if (this.attempted.has(key)) return false;
    this.attempted.add(key);
    return true;
  }

  private isLastWord(): boolean {
    return this.source === null && this.wordIndex === this.words.length - 1;
  }

  private topUp(): number {
    if (!this.source || this.words.length - this.wordIndex >= LOW_WATER) return 0;
    const more = this.source.next(BATCH);
    if (more.length === 0) {
      // The stream ran dry: treat what we have as a fixed text from here on.
      this.source = null;
      this.words[this.words.length - 1].sep = "";
      return 0;
    }
    for (const t of more) this.words.push(toWord(t));
    return more.length;
  }
}
