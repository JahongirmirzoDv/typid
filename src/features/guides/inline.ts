/**
 * Guide text marks a key, or something to type, with a pair of backticks:
 * "Press `Tab`, then `Enter`", and a link to a page of this site as
 * "[most common words](/practice/top-words/)". This splits a string into plain
 * runs, keys and links, so the template can draw each key as a key cap.
 */

export type InlinePart = { type: "text" | "key"; value: string } | { type: "link"; value: string; href: string };

/** Keys come first: "`[` `]`" is two of them. An address starts with one slash, so a link cannot leave the site. */
const MARK = /`([^`]+)`|\[([^\]`]+)\]\((\/(?!\/)[^)\s]*)\)/g;

/** The runs of a string, in order. A backtick with no partner stays plain text. */
export function parseInline(text: string): InlinePart[] {
  const parts: InlinePart[] = [];
  let from = 0;
  for (const match of text.matchAll(MARK)) {
    if (match.index > from) parts.push({ type: "text", value: text.slice(from, match.index) });
    parts.push(match[1] !== undefined ? { type: "key", value: match[1] } : { type: "link", value: match[2], href: match[3] });
    from = match.index + match[0].length;
  }
  if (from < text.length) parts.push({ type: "text", value: text.slice(from) });
  return parts;
}
