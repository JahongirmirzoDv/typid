/**
 * The shape of a written guide. Guides are plain data, so one template can
 * draw them all and a test can count their words.
 *
 * In any text, a pair of backticks marks a key or something to type:
 * "Press `Tab`, then `Enter`". The template draws it as a key cap.
 */

/** One piece of a section. */
export type GuideBlock =
  | { type: "p"; text: string }
  /** A bulleted list, or numbered steps when `ordered` is true. */
  | { type: "list"; items: string[]; ordered?: boolean }
  /** A short piece of advice set apart from the text. */
  | { type: "tip"; text: string };

export interface GuideSection {
  heading: string;
  blocks: GuideBlock[];
}

/** Where the "Try it now" button goes. */
export interface GuideLink {
  /** A page of this site, with a trailing slash, e.g. "/learn/home-fj/". */
  href: string;
  label: string;
}

export interface Guide {
  /** URL slug: /guide/<slug>/. */
  slug: string;
  title: string;
  /** One or two sentences: shown on the guide list and used as the page description. */
  summary: string;
  /** Reading time in minutes. */
  minutes: number;
  tryIt: GuideLink;
  sections: GuideSection[];
}
