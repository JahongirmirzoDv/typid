/** The names of a command as the list shows them, one cap each: ":w  :q" is two, "Ctrl-r 0 (typing)" is one with a note. */
export interface Names {
  names: string[];
  /** When it works: "typing", "selecting". */
  note: string | null;
}

export function namesOf(keys: string): Names {
  const found = /^(.*\S)\s+\(([a-z ]+)\)$/.exec(keys);
  const text = found ? found[1] : keys;
  // Single letters stand one space apart: "h j k l".
  const names = /^\S( \S)+$/.test(text) ? text.split(" ") : text.split(/ {2,}/);
  return { names, note: found ? found[2] : null };
}
