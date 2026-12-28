/** A demonstration as a row of pictures, and how long each stays. Pure. */
import type { DemoBeat } from "@/content/vim/types";
import { press } from "@/engine/vim/index";
import { parseKeys } from "@/engine/vim/keys";
import { startTask } from "@/engine/vim/task";
import type { VimKey, VimState } from "@/engine/vim/types";

export interface Frame {
  /** Index of the beat, or -1 for the text before the first. */
  beat: number;
  /** How many keys of the beat are pressed. */
  pressed: number;
  state: VimState;
}

export interface Playback {
  frames: readonly Frame[];
  /** The keys of each beat, and the state in which it begins. */
  beats: readonly { keys: readonly VimKey[]; start: VimState }[];
}

export function playbackOf(start: string, beats: readonly DemoBeat[], before?: string): Playback {
  let state = startTask({ start, before });
  const frames: Frame[] = [{ beat: -1, pressed: 0, state }];
  const parts = beats.map((beat, i) => {
    const part = { keys: parseKeys(beat.keys), start: state };
    // The caption and the keys are there a moment before the first key is pressed.
    frames.push({ beat: i, pressed: 0, state });
    part.keys.forEach((key, k) => {
      state = press(state, key).state;
      frames.push({ beat: i, pressed: k + 1, state });
    });
    return part;
  });
  return { frames, beats: parts };
}

/** Time to read a sentence without hurry, about eighteen letters in a second, for people who learn English too. */
export const readingMs = (text: string): number => 1000 + text.length * 55;

const LOOK_MS = 900;
const COMMAND_MS = 420;
const TYPED_MS = 110;

const isTyping = (state: VimState) => state.mode === "insert" || state.mode === "replace" || state.prompt !== "";

/** How long a frame stays while the demonstration plays by itself. */
export function holdMs({ frames, beats }: Playback, at: number, captions: readonly DemoBeat[]): number {
  const frame = frames[at];
  if (frame.beat < 0) return LOOK_MS;
  const { keys } = beats[frame.beat];
  const step = isTyping(frame.state) ? TYPED_MS : COMMAND_MS;
  if (frame.pressed === 0) return LOOK_MS;
  if (frame.pressed < keys.length) return step;
  // What is left of the time for the caption, which was there from the start of the beat.
  let spent = 0;
  for (let i = at - 1; i >= 0 && frames[i].beat === frame.beat; i--) spent += holdMs({ frames, beats }, i, captions);
  return Math.max(LOOK_MS, readingMs(captions[frame.beat].say) - spent);
}

/** The end of the beat after this one, or of this one when it is only half played. */
export function stepForward(frames: readonly Frame[], at: number): number {
  const isEnd = (i: number) => frames[i + 1]?.beat !== frames[i].beat;
  let to = Math.min(at + 1, frames.length - 1);
  while (!isEnd(to)) to++;
  return to;
}

/** The end of the beat before this one. */
export function stepBack(frames: readonly Frame[], at: number): number {
  let to = at;
  while (to > 0 && frames[to].beat === frames[at].beat) to--;
  return to;
}
