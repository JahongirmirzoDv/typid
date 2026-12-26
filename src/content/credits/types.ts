/** One third-party source used by the site, shown on the credits page. */
export interface Credit {
  /** What it is, e.g. "English word frequency list". */
  what: string;
  /** Title of the work or dataset. */
  title: string;
  /** Author or organisation. */
  by: string;
  /** Licence name, e.g. "CC BY 3.0", "Public domain", "OFL 1.1". */
  licence: string;
  /** Where it came from. */
  url: string;
  /** What we changed, if anything. */
  changes?: string;
}
