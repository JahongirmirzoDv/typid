/** Helping Typid: where to give a tip, and where the code is. No imports from pages, so that every page can use it. */
import { hostName } from "./siteUrl";

/** A page on another site where people can give a tip. */
export interface TipPlace {
  href: string;
  name: string;
  /** What somebody needs there, or null when that is not known here. */
  about: string | null;
}

/** The services we know something about. A path that is only the start of an address belongs to nobody. */
const SERVICES: readonly { page: RegExp; name: string; about: string }[] = [
  { page: /^https:\/\/github\.com\/sponsors\/[\w-]+$/, name: "GitHub Sponsors", about: "You need a GitHub account." },
  { page: /^https:\/\/taps\.(so|uz)\/[\w.-]+$/, name: "taps.so", about: "In so'm, with Uzcard, Humo, Visa or Mastercard." },
  { page: /^https:\/\/ko-fi\.com\/[\w-]+$/, name: "Ko-fi", about: "You choose how much you give." },
];

/** A full https address with a page in it, and nothing that a plain link to a page would not have. */
function plainPage(text: string): string | null {
  try {
    const url = new URL(text);
    const plain = url.protocol === "https:" && url.username === "" && url.password === "" && url.search === "" && url.hash === "";
    return plain && /[^/]/.test(url.pathname) ? text.replace(/\/+$/, "") : null;
  } catch {
    return null;
  }
}

/**
 * The pages for tips as the build was given them, with spaces in between.
 * Without any, nothing on the site speaks of tips. Something else stops the
 * build: with a wrong address, money would go astray.
 */
export function tipPlaces(given: string | undefined): TipPlace[] {
  const texts = given?.split(/\s+/).filter(Boolean) ?? [];
  return texts.map((text, i) => {
    const href = plainPage(text);
    if (href === null || text.endsWith(",") || href === "https://github.com/sponsors" || texts.indexOf(text) !== i) {
      throw new Error(
        `NEXT_PUBLIC_TIP_PAGES must be the full addresses of your pages, such as https://github.com/sponsors/your-name, each once and with a space in between. This is not one: "${text}".`,
      );
    }
    const known = SERVICES.find((service) => service.page.test(href));
    return { href, name: known?.name ?? hostName(href), about: known?.about ?? null };
  });
}

/** The address of the code as the build was given it, with no slash at the end, or null. */
export function sourceUrl(given: string | undefined): string | null {
  const text = given?.trim() ?? "";
  if (text === "") return null;
  const href = plainPage(text);
  // The pages say "on GitHub" and lead to its form for mistakes.
  if (href === null || !/^https:\/\/github\.com\/[\w-]+\/[\w.-]+$/.test(href)) throw new Error(`NEXT_PUBLIC_SOURCE_URL must be the full address of a project on GitHub, such as https://github.com/your-name/typid, not "${text}".`);
  return href;
}

/** Both are set by the owner in `.env.production`. */
export const TIP_PLACES = tipPlaces(process.env.NEXT_PUBLIC_TIP_PAGES);
export const SOURCE_URL = sourceUrl(process.env.NEXT_PUBLIC_SOURCE_URL);
