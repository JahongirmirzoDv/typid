// Writes public/third-party-licences.txt: the full licence texts of what other
// people made and the site passes on to its visitors. The Credits page links to it.
//
//   node scripts/third-party-licences.mjs
//
// Run it after an update of the packages. A test compares the file with what
// this script would write, so it cannot be forgotten.
import { readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

/** What stands together under one text: names, and the files that hold the text. */
const PARTS = [
  { names: ["react", "react-dom", "scheduler", "react-server-dom-turbopack (inside next)"], files: ["node_modules/react/LICENSE"] },
  { names: ["next"], files: ["node_modules/next/license.md"] },
  { names: ["process (inside next)"], files: ["node_modules/next/dist/compiled/process/LICENSE"] },
  { names: ["@swc/helpers (inside next)"], files: ["node_modules/@swc/helpers/LICENSE"] },
  // Three packages inside the script Next.js has for old browsers. Their texts are not in node_modules/next. They
  // are from unpkg.com: core-js@3.38.1/LICENSE, whatwg-fetch@3.0.0/LICENSE and object-assign@4.1.1/license.
  { names: ["core-js (inside next)"], files: ["data-src/licences/core-js.txt"] },
  { names: ["whatwg-fetch (inside next)"], files: ["data-src/licences/whatwg-fetch.txt"] },
  { names: ["object-assign (inside next)"], files: ["data-src/licences/object-assign.txt"] },
  { names: ["zustand"], files: ["node_modules/zustand/LICENSE"] },
  { names: ["dexie", "safari-14-idb-fix (inside dexie, by Jake Archibald)"], files: ["node_modules/dexie/LICENSE", "node_modules/dexie/NOTICE"] },
  // From unpkg.com: tslib@2.8.1/LICENSE.txt
  { names: ["tslib (inside dexie)"], files: ["data-src/licences/tslib.txt"] },
  { names: ["lucide-react (the icons)"], files: ["node_modules/lucide-react/LICENSE"] },
  { names: ["tailwindcss"], files: ["node_modules/tailwindcss/LICENSE"] },
  { names: ["The typefaces"], files: ["data-src/licences/fonts.txt"] },
];

const RULE = "=".repeat(78);
const root = new URL("../", import.meta.url);
const read = (path) => readFileSync(new URL(path, root), "utf8").replaceAll("\r\n", "\n").trim();

/** The whole file as text. */
export function licenceTexts() {
  const head =
    "Typid uses software and typefaces that other people made and share freely.\n" +
    "These are their licences. The word lists and the books are on the Credits page.";
  const parts = PARTS.map(({ names, files }) => `${RULE}\n${names.join(", ")}\n${RULE}\n\n${files.map(read).join("\n\n")}`);
  return `${[head, ...parts].join("\n\n")}\n`;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  writeFileSync(new URL("public/third-party-licences.txt", root), licenceTexts());
  console.log("Wrote public/third-party-licences.txt");
}
