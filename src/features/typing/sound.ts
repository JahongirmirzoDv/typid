import type { Settings } from "@/store/settings";

/**
 * Key sounds made in the browser with the Web Audio API: no audio files to
 * download or license. One AudioContext is created on the first keystroke
 * (browsers require a user gesture) and reused.
 */

let ctx: AudioContext | null = null;
let noise: AudioBuffer | null = null;

function context(): AudioContext | null {
  if (typeof window === "undefined") return null;
  if (!ctx) {
    const Ctor = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!Ctor) return null;
    ctx = new Ctor({ latencyHint: "interactive" });
  }
  if (ctx.state === "suspended") void ctx.resume();
  return ctx;
}

function noiseBuffer(c: AudioContext): AudioBuffer {
  if (!noise) {
    noise = c.createBuffer(1, Math.floor(c.sampleRate * 0.05), c.sampleRate);
    const data = noise.getChannelData(0);
    // A fixed pseudo-random sequence: the click sounds the same every time.
    let seed = 1;
    for (let i = 0; i < data.length; i++) {
      seed = (seed * 16807) % 2147483647;
      data[i] = (seed / 2147483647) * 2 - 1;
    }
  }
  return noise;
}

function burst(c: AudioContext, freq: number, q: number, gain: number, seconds: number): void {
  const src = c.createBufferSource();
  src.buffer = noiseBuffer(c);
  const filter = c.createBiquadFilter();
  filter.type = "bandpass";
  filter.frequency.value = freq;
  filter.Q.value = q;
  const g = c.createGain();
  g.gain.setValueAtTime(gain, c.currentTime);
  g.gain.exponentialRampToValueAtTime(0.0001, c.currentTime + seconds);
  src.connect(filter).connect(g).connect(c.destination);
  src.start();
  src.stop(c.currentTime + seconds);
}

function tone(c: AudioContext, freq: number, type: OscillatorType, gain: number, seconds: number): void {
  const osc = c.createOscillator();
  osc.type = type;
  osc.frequency.value = freq;
  const g = c.createGain();
  g.gain.setValueAtTime(gain, c.currentTime);
  g.gain.exponentialRampToValueAtTime(0.0001, c.currentTime + seconds);
  osc.connect(g).connect(c.destination);
  osc.start();
  osc.stop(c.currentTime + seconds);
}

/** Plays the configured key sound, or the error sound for a wrong key. */
export function playKey(settings: Pick<Settings, "sound" | "volume" | "errorSound">, wrong: boolean): void {
  if (settings.sound === "off" && !(wrong && settings.errorSound)) return;
  const c = context();
  if (!c) return;
  const v = Math.max(0, Math.min(1, settings.volume));
  if (wrong && settings.errorSound) {
    tone(c, 160, "square", 0.12 * v, 0.12);
    return;
  }
  switch (settings.sound) {
    case "click":
      burst(c, 3200, 1.2, 0.5 * v, 0.03);
      break;
    case "soft":
      tone(c, 520, "sine", 0.18 * v, 0.05);
      break;
    case "typewriter":
      burst(c, 1800, 0.8, 0.7 * v, 0.045);
      tone(c, 110, "triangle", 0.2 * v, 0.06);
      break;
  }
}
