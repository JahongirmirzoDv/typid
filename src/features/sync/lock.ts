/**
 * One thing at a time. A round of syncing, and whatever else must not meet
 * one, is done in `alone`: it holds a lock that all tabs of this browser know.
 * Small on purpose, so that a page can use it without the code for syncing.
 */

/** Browsers without locks (all have them since 2022) keep at least the order within this tab. */
let turn: Promise<unknown> = Promise.resolve();

/** Does `work` when nothing else in here is under way, in this tab or another one. */
export function alone<T>(work: () => Promise<T>): Promise<T> {
  const locks = typeof navigator === "undefined" ? undefined : navigator.locks;
  const next = turn.then(() => (locks ? (locks.request("typid.sync", work) as Promise<T>) : work()));
  turn = next.catch(() => undefined);
  return next;
}

/** Ends the request that is under way. */
let underWay: AbortController | null = null;

/** Called by a round when it begins. It has to stop when the signal says so, and to call `over` at its end. */
export function beginRound(): { ended: AbortSignal; over(): void } {
  const stop = new AbortController();
  underWay = stop;
  return {
    ended: stop.signal,
    over: () => {
      if (underWay === stop) underWay = null;
    },
  };
}

/** Ends the round that is under way in this tab, if there is one: it may wait for the network, and hold up all others. */
export function endRound(): void {
  underWay?.abort();
}
