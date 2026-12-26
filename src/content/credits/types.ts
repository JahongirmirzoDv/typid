/** One third-party source used by the site, shown on the credits page. */
export interface Credit {
  /** What it is, e.g. "English word frequency list". */
  what: string;
  /** Title of the work or dataset. */
  title: string;
  /** Author or organisation. */
  by: string;
  /**
   * Licence name, e.g. "Public domain", "OFL 1.1". When the licence says its address must go with
   * every copy (CC BY does), the address follows the name: "CC BY 3.0, https://creativecommons.org/licenses/by/3.0/".
   */
  licence: string;
  /** Where it came from. */
  url: string;
  /** What we changed, if anything. */
  changes?: string;
}
