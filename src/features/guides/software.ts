/**
 * The software by other people that reaches a visitor's browser as part of
 * the site: the icons and the code libraries. Shown on the credits page, under
 * the sources of the content (`CREDITS` in `src/content/credits.ts`).
 *
 * Each row names the npm packages it covers. A test reads `package.json` and
 * checks that every shipped package has a row and that the row names the
 * licence the package itself gives, so add a row when you add a dependency.
 */
import type { Credit } from "@/content/credits";

export interface SoftwareCredit extends Credit {
  /** The npm packages this row is the credit for. */
  packages: readonly string[];
}

export const SOFTWARE_CREDITS: readonly SoftwareCredit[] = [
  {
    what: "Icons",
    title: "Lucide",
    // node_modules/lucide-react/LICENSE: ISC for Lucide, and MIT for the icons it took over from Feather.
    by: "Lucide Icons and Contributors. Some of the icons come from Feather, by Cole Bemis",
    licence: "ISC License. The icons from Feather: MIT License",
    url: "https://lucide.dev/",
    packages: ["lucide-react"],
  },
  {
    what: "Software",
    title: "React",
    by: "Meta Platforms, Inc. and affiliates",
    licence: "MIT License",
    url: "https://react.dev/",
    packages: ["react", "react-dom"],
  },
  {
    what: "Software",
    title: "Next.js",
    by: "Vercel, Inc.",
    licence: "MIT License",
    url: "https://nextjs.org/",
    packages: ["next"],
  },
  {
    what: "Software",
    title: "core-js",
    by: "Denis Pushkarev",
    licence: "MIT License",
    url: "https://github.com/zloirock/core-js",
    // Not a package of ours: Next.js brings it along inside its script for old browsers.
    packages: [],
  },
  {
    what: "Software",
    title: "Zustand",
    by: "Paul Henschel",
    licence: "MIT License",
    url: "https://github.com/pmndrs/zustand",
    packages: ["zustand"],
  },
  {
    what: "Software",
    title: "Dexie.js",
    by: "David Fahlander",
    licence: "Apache License 2.0",
    url: "https://dexie.org/",
    packages: ["dexie"],
  },
  {
    what: "Software",
    title: "Tailwind CSS",
    by: "Tailwind Labs, Inc.",
    licence: "MIT License",
    url: "https://tailwindcss.com/",
    packages: ["tailwindcss"],
  },
];
