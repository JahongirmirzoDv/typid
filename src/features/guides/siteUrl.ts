/**
 * The site's own address. It is a file by itself, with no imports, because
 * pages load it in the browser (a shared result names the site): `site.ts`
 * knows every page, and brings the text of all the guides with it.
 */

/** The address the sitemap and robots.txt carry until the build is told the real one. No site lives there. */
export const PLACEHOLDER_SITE_URL = "https://typid.example";

/**
 * The site's address as the build was given it, with no slash at the end, or
 * the placeholder when it was given none. An address that is not a full web
 * address stops the build: a sitemap with a broken address is worse than none.
 */
export function siteUrl(given: string | undefined): string {
  const text = given?.trim() ?? "";
  if (text === "") return PLACEHOLDER_SITE_URL;
  let url: URL | null = null;
  try {
    url = new URL(text);
  } catch {
    // Not an address at all: refused below.
  }
  if (!url || !/^https?:$/.test(url.protocol) || url.search !== "" || url.hash !== "") {
    throw new Error(`NEXT_PUBLIC_SITE_URL must be the site's full address, such as https://typid.example, not "${text}".`);
  }
  return `${url.origin}${url.pathname}`.replace(/\/+$/, "");
}

/**
 * The public address of the site, with no slash at the end.
 *
 * OWNER: give the real address when you build the site for going online:
 *
 *   NEXT_PUBLIC_SITE_URL=https://typid.example npm run build
 *
 * (or put that line, without the command, in a file named `.env.production`).
 * The sitemap and robots.txt are built from it. Without it they carry the
 * placeholder above, and search engines are told an address that does not exist.
 */
export const SITE_URL = siteUrl(process.env.NEXT_PUBLIC_SITE_URL);

/** A full address for a path on this site. */
export function absoluteUrl(path: string, base: string = SITE_URL): string {
  return `${base.replace(/\/+$/, "")}/${path.replace(/^\/+/, "")}`;
}

/** The site a link goes to, for showing in place of a long address: "gutenberg.org". */
export function hostName(url: string): string {
  try {
    return new URL(url).hostname.replace(/^www\./, "");
  } catch {
    return url;
  }
}
