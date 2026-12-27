/**
 * A typing session whose clock can be stopped. Bot Race is typed on the
 * ordinary typing surface, which stamps every key with the time on the wall;
 * this session takes away the time spent paused before it looks at a stamp.
 * Its log, its start and its end are therefore on the session's own clock, and
 * a run with a pause in it is recorded exactly as the same run without one.
 *
 * Like the session it extends it reads no clock: every call is given its time.
 */
import { TypingSession } from "@/engine/session";
import type { KeyMeta, SessionRecord, Update } from "@/engine/types";

const IGNORED: Update = { accepted: false, dirty: [], appended: 0, blocked: false, ended: null };

export class PausableSession extends TypingSession {
  /** When the pause that is on began, or `null` while the clock runs. */
  private pausedAt: number | null = null;
  /** The length of every pause that has ended, added up. */
  private pausedMs = 0;

  get paused(): boolean {
    return this.pausedAt !== null;
  }

  /** Stops the clock at `t`. False when there is nothing to stop: already paused, or the session is over. */
  pause(t: number): boolean {
    if (this.paused || this.status === "finished" || this.status === "failed") return false;
    this.pausedAt = t;
    return true;
  }

  /** Starts the clock again at `t`, from where it stopped. False when it was not paused. */
  resume(t: number): boolean {
    if (this.pausedAt === null) return false;
    this.pausedMs += Math.max(0, t - this.pausedAt);
    this.pausedAt = null;
    return true;
  }

  /** Keys pressed while paused are not part of the run. */
  override input(ch: string, t: number, meta?: KeyMeta): Update {
    return this.paused ? IGNORED : super.input(ch, this.own(t), meta);
  }

  override backspace(t: number, word = false): Update {
    return this.paused ? IGNORED : super.backspace(this.own(t), word);
  }

  override tick(t: number): Update {
    return super.tick(this.own(t));
  }

  override finish(t: number): Update {
    return super.finish(this.own(t));
  }

  /** Milliseconds of typing since the first key: the time spent paused is left out. */
  override elapsed(t: number): number {
    return super.elapsed(this.own(t));
  }

  override record(now?: number): SessionRecord {
    return super.record(now === undefined ? undefined : this.own(now));
  }

  /** `t` on the session's own clock, which stands still during a pause. */
  private own(t: number): number {
    return (this.pausedAt === null ? t : Math.min(t, this.pausedAt)) - this.pausedMs;
  }
}
