/**
 * Speaking a key aloud for Letter dictation, with the browser's own voices
 * (`speechSynthesis`): nothing is downloaded and nothing leaves the device.
 * Call `speak` only in the browser, from effects and event handlers.
 */

const NAMES: Readonly<Record<string, string>> = {
  "`": "backtick",
  "~": "tilde",
  "!": "exclamation mark",
  "@": "at sign",
  "#": "hash",
  $: "dollar sign",
  "%": "percent",
  "^": "caret",
  "&": "ampersand",
  "*": "star",
  "(": "left round bracket",
  ")": "right round bracket",
  "-": "minus",
  _: "underscore",
  "=": "equals",
  "+": "plus",
  "[": "left square bracket",
  "]": "right square bracket",
  "{": "left curly bracket",
  "}": "right curly bracket",
  "\\": "backslash",
  "|": "vertical bar",
  ";": "semicolon",
  ":": "colon",
  "'": "apostrophe",
  '"': "quote mark",
  ",": "comma",
  ".": "dot",
  "<": "less than",
  ">": "greater than",
  "/": "slash",
  "?": "question mark",
  " ": "space",
};

/**
 * What to say for a key. A letter is said as a capital, so a voice reads its
 * name ("A") instead of a word ("a"); punctuation is named in words.
 */
export function spokenName(key: string): string {
  if (/^[a-z]$/i.test(key)) return key.toUpperCase();
  return NAMES[key] ?? key;
}

/** True when this browser can speak. */
export function canSpeak(): boolean {
  return (
    typeof window !== "undefined" &&
    typeof window.speechSynthesis !== "undefined" &&
    typeof window.SpeechSynthesisUtterance !== "undefined"
  );
}

/** True when the browser reports at least one voice. Some report none until `voiceschanged` fires. */
export function hasVoices(): boolean {
  return canSpeak() && window.speechSynthesis.getVoices().length > 0;
}

/**
 * Says `text`, cutting off anything still being said. `onFail` is called when
 * the browser cannot speak it, so the caller can show the letter instead.
 */
export function speak(text: string, onFail?: () => void): void {
  if (!canSpeak()) {
    onFail?.();
    return;
  }
  try {
    const synth = window.speechSynthesis;
    synth.cancel();
    const utterance = new SpeechSynthesisUtterance(text);
    utterance.lang = "en-US";
    utterance.rate = 0.9;
    utterance.onerror = (e) => {
      // Being cut off by the next letter is not a failure.
      if (e.error !== "interrupted" && e.error !== "canceled") onFail?.();
    };
    synth.speak(utterance);
  } catch {
    onFail?.();
  }
}

/** Stops anything being said. */
export function stopSpeaking(): void {
  if (canSpeak()) window.speechSynthesis.cancel();
}
