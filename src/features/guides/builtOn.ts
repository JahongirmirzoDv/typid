/**
 * The day this version of the site was made: "29 December 2026". For server
 * components only, which run once, in the build. In the browser it would be the
 * day of the visit, so client components are given it as a prop.
 */
export const BUILT_ON = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" }).format(new Date());
