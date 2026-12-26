/**
 * Guide text marks a key, or something to type, with a pair of backticks:
 * "Press `Tab`, then `Enter`". This splits a string into plain runs and keys
 * so the template can draw each key as a key cap.
 */

export interface InlinePart {
  type: "text" | "key";
  value: string;
}

const MARK = /`([^`]+)`/g;

/** The runs of a string, in order. A backtick with no partner stays plain text. */
export function parseInline(text: string): InlinePart[] {
  const parts: InlinePart[] = [];
  let from = 0;
  for (const match of text.matchAll(MARK)) {
    if (match.index > from) parts.push({ type: "text", value: text.slice(from, match.index) });
    parts.push({ type: "key", value: match[1] });
    from = match.index + match[0].length;
  }
  if (from < text.length) parts.push({ type: "text", value: text.slice(from) });
  return parts;
}
