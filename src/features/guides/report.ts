/** Reporting a mistake by e-mail: where to, and what is filled in. No imports from pages, so that every page can use it. */
import { SITE_URL, absoluteUrl } from "./siteUrl";

/**
 * The address for reports as the build was given it, or null when it was given
 * none: then nothing on the site offers or mentions reports. Something that is
 * not one plain address stops the build, as a broken site address does.
 */
export function contactEmail(given: string | undefined): string | null {
  const text = given?.trim() ?? "";
  if (text === "") return null;
  if (!/^[\w.+-]+@[\w-]+(\.[\w-]+)+$/.test(text)) {
    throw new Error(`NEXT_PUBLIC_CONTACT_EMAIL must be one e-mail address, such as mistakes@typid.example, not "${text}".`);
  }
  return text;
}

/** Set by the owner in `.env.production`. */
export const CONTACT_EMAIL = contactEmail(process.env.NEXT_PUBLIC_CONTACT_EMAIL);

const SUBJECT = "A mistake on Typid";

/**
 * The text of a report. `path` is the page alone, or null when it is not known
 * yet: what comes after "?" or "#" can hold a name or a teacher's note.
 */
export function reportText(path: string | null, builtOn: string, site: string = SITE_URL): string {
  const page = path === null ? "" : `Page: ${absoluteUrl(path, site)}\n`;
  return `What is wrong?\n\n\n\n${page}Version of Typid: ${builtOn}\n`;
}

/** The link that opens an e-mail with this text in it. */
export function reportHref(email: string, text: string): string {
  // Written out by hand: URLSearchParams makes a space a plus sign, and mail programs show that as it is.
  return `mailto:${email}?subject=${encodeURIComponent(SUBJECT)}&body=${encodeURIComponent(text.replaceAll("\n", "\r\n"))}`;
}
