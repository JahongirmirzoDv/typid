/**
 * What the about, privacy and credits pages say, checked against what the site
 * really does. These pages make promises, so a promise the code does not keep
 * is a defect, the same as a wrong number.
 */
import { existsSync, readFileSync } from "node:fs";
import { KEEP_DAYS, KEEP_UNUSED_DAYS } from "../../../worker/sync";
import path from "node:path";
import type { ReactElement, ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { CREDITS } from "@/content/credits";
import { SYNCED_TABLES } from "@/features/sync/merge";
import {
  FINGER_DAYS,
  FLUENCY_DAYS,
  FLUENCY_OFF_PERCENT,
  FLUENCY_ON_PERCENT,
  FLUENCY_WINDOW,
  PLACE_DAYS,
  PLACE_MAX_MS,
  newKnowledge,
  recordFinger,
  recordPlace,
  recordPress,
  type KeyKnowledge,
} from "@/engine/mastery";
import { AboutPage } from "./AboutPage";
import { CreditsPage } from "./CreditsPage";
import { PrivacyPage } from "./PrivacyPage";
import { SOFTWARE_CREDITS } from "./software";

vi.mock("next/link", () => ({
  default: ({ href, children, ...rest }: { href: string; children: ReactNode }) => (
    <a href={href} {...rest}>
      {children}
    </a>
  ),
}));

const ENTITIES: Record<string, string> = { "&amp;": "&", "&quot;": '"', "&#x27;": "'", "&lt;": "<", "&gt;": ">" };

/** The words of a piece of HTML, as a reader sees them: no tags, single spaces. */
function wordsOf(html: string): string {
  return html
    .replace(/<[^>]+>/g, " ")
    .replace(/&(?:amp|quot|#x27|lt|gt);/g, (entity) => ENTITIES[entity])
    .replace(/\s+/g, " ")
    .trim();
}

/** The words of a page. */
function textOf(page: ReactElement): string {
  return wordsOf(renderToStaticMarkup(page));
}

/** The words of each list item of a page. */
function itemsOf(page: ReactElement): string[] {
  return [...renderToStaticMarkup(page).matchAll(/<li>([\s\S]*?)<\/li>/g)].map((m) => wordsOf(m[1]));
}

describe("AboutPage", () => {
  const text = textOf(<AboutPage />);

  it("names the two checks on finger use that Typid makes", () => {
    expect(text).toContain("which Shift key you pressed");
    expect(text).toContain("pick the right finger in a quiz");
  });

  it("does not say Typid notices a hand that has drifted", () => {
    // No lesson step looks at which wrong key was pressed to tell that a hand has slid sideways: a wrong key
    // only gets "That was K. Look for F." Put the claim back only together with a check that does it.
    expect(text).not.toMatch(/drift/i);
    expect(text).toContain("and whether you can pick the right finger in a quiz. The rest is up to you.");
  });

  it("counts the icons and the software among the things that were not made for Typid", () => {
    expect(text).toMatch(/the icons and the software[^.]*come from openly licensed sources/);
  });
});

describe("AboutPage, on the three lights", () => {
  const text = textOf(<AboutPage />);
  const items = itemsOf(<AboutPage />);
  const item = (name: string) => items.find((i) => i.startsWith(`${name}.`));

  /** One unhinted press of a key on a day: what the Fluency light is judged on. */
  const press = (k: KeyKnowledge, correct: boolean, day: string) => recordPress(k, { correct, hinted: false }, day);
  /** `right` correct presses and then `wrong` misses, all on one day. */
  const presses = (k: KeyKnowledge, right: number, wrong: number, day: string) => {
    for (let i = 0; i < right; i++) k = press(k, true, day);
    for (let i = 0; i < wrong; i++) k = press(k, false, day);
    return k;
  };

  it("writes the numbers the rules use", () => {
    expect([PLACE_MAX_MS, PLACE_DAYS, FINGER_DAYS]).toEqual([3000, 3, 2]);
    expect([FLUENCY_ON_PERCENT, FLUENCY_OFF_PERCENT, FLUENCY_WINDOW, FLUENCY_DAYS]).toEqual([95, 90, 30, 2]);
  });

  it("asks Place for three different days with no miss in between, not three days in a row", () => {
    expect(text).not.toMatch(/days running|days in a row/);
    expect(item("Place")).toBe(
      "Place. You found the key on a blank keyboard in under three seconds, on three different days with no miss in between.",
    );

    // The rule the sentence describes: a Monday, the Thursday after and the Tuesday after that light Place.
    const quick = { correct: true, ms: 2999 };
    let k = newKnowledge("f", 0);
    for (const day of ["2026-12-07", "2026-12-10"]) k = recordPlace(k, quick, day);
    expect(k.place.lit).toBe(false);
    expect(recordPlace(k, quick, "2026-12-15").place.lit).toBe(true);
    // Exactly three seconds is not under three seconds, and a miss in between starts the count again: 1 day, not 3.
    expect(recordPlace(k, { correct: true, ms: 3000 }, "2026-12-15").place.lit).toBe(false);
    const missed = recordPlace(recordPlace(k, { correct: false, ms: 500 }, "2026-12-12"), quick, "2026-12-15");
    expect(missed.place).toEqual({ streak: 1, lastDay: "2026-12-15", lit: false });
  });

  it("asks Finger for two different days with no miss in between", () => {
    expect(item("Finger")).toBe("Finger. You picked the right finger for it on two different days with no miss in between.");

    // Two Mondays a fortnight apart light Finger; twice on one day does not.
    const once = recordFinger(newKnowledge("f", 0), true, "2026-12-07");
    expect(recordFinger(once, true, "2026-12-07").finger.lit).toBe(false);
    expect(recordFinger(once, true, "2026-12-21").finger.lit).toBe(true);
    expect(recordFinger(recordFinger(once, false, "2026-12-14"), true, "2026-12-21").finger.lit).toBe(false);
  });

  it("asks Fluency for at least 95% of the last 30 presses without hints, on two different days", () => {
    expect(item("Fluency")).toBe(
      "Fluency. At least 95% of your last 30 presses without hints were right, on two different days.",
    );

    // 29 of 30 is 96.6%, which counts. 28 of 30 is 93.3%, which does not.
    const monday = presses(newKnowledge("f", 0), 29, 1, "2026-12-07");
    expect(monday.fluency.days).toEqual(["2026-12-07"]);
    expect(presses(newKnowledge("f", 0), 28, 2, "2026-12-07").fluency.days).toEqual([]);
    // The second day need not be the next one. Thirty more right presses on the Friday light it.
    expect(monday.fluency.lit).toBe(false);
    expect(presses(monday, 30, 0, "2026-12-11").fluency.lit).toBe(true);
  });

  it("says that the days need not follow each other and what puts a light out again", () => {
    expect(text).toContain(
      "The days do not have to follow each other. A light can go out again. " +
        "A miss puts out Place or Finger, and the count of days starts again. " +
        "Fluency goes out when fewer than 90% of your last 30 presses were right, and comes back at 95%.",
    );

    // A lit Place and a lit Finger go out on one miss.
    let k = newKnowledge("f", 0);
    for (const day of ["2026-12-07", "2026-12-08", "2026-12-09"]) {
      k = recordFinger(recordPlace(k, { correct: true, ms: 1000 }, day), true, day);
    }
    expect([k.place.lit, k.finger.lit]).toEqual([true, true]);
    expect(recordPlace(k, { correct: false, ms: 1000 }, "2026-12-10").place).toMatchObject({ streak: 0, lit: false });
    expect(recordFinger(k, false, "2026-12-10").finger).toMatchObject({ streak: 0, lit: false });

    // A lit Fluency stays on at 27 of 30 (exactly 90%), goes out at 26 of 30 (86.6%) and is back at 29 of 30.
    let f = presses(presses(newKnowledge("f", 0), 30, 0, "2026-12-07"), 30, 0, "2026-12-08");
    expect(f.fluency.lit).toBe(true);
    f = presses(f, 0, 3, "2026-12-09");
    expect(f.fluency.lit).toBe(true);
    f = presses(f, 0, 1, "2026-12-09");
    expect(f.fluency.lit).toBe(false);
    // 29 more right presses push three of the four misses out of the last 30: 29 of 30 again.
    expect(presses(f, 29, 0, "2026-12-09").fluency.lit).toBe(true);
  });
});

describe("PrivacyPage", () => {
  const text = textOf(<PrivacyPage />);
  const items = itemsOf(<PrivacyPage />);

  it("says that some browsers report errors to the host: Cloudflare asks for it in every answer, and on a workers.dev address it cannot be turned off", () => {
    // Seen in Chromium: after a page that does not exist, and after the first look for a synced copy, it sent a
    // report to b.nel.cloudflare.com. The Content-Security-Policy does not stop that.
    expect(items.find((item) => item.startsWith("No requests to other companies"))).toContain("with one exception");
    expect(text).toContain("some browsers, such as Chrome and Edge, send a short report to the hosting company, Cloudflare");
  });

  it("does not say a name is never asked for: the certificate page has a box for one", () => {
    expect(text).not.toMatch(/never asked for a name/);
    expect(text).not.toMatch(/asks nobody for personal information/);
    expect(text).toContain("No accounts. You never have to give a name, an email address or a password.");
  });

  it("counts the name on a certificate among the things local storage holds", () => {
    // `certificateName` is part of the progress store, which is kept in local storage.
    const localStorage = items.find((item) => item.startsWith("Local storage"));
    expect(localStorage).toMatch(/the name on your certificate, if you add one/);
  });

  it("tells a child that the name box can stay empty", () => {
    expect(text).toContain("A child can use every part of the site without giving a name.");
    expect(text).toMatch(/certificate has a box for a name\. It can stay empty/);
    // Handing in results to a teacher is the one place that does ask.
    expect(text).toContain("The file with results for a teacher needs a name, and a nickname is enough.");
  });

  it("names every kind of source the credits page links to", () => {
    expect(text).toMatch(/the sources of the word lists, the books, the typefaces, the icons and the software/);
  });
});

describe("PrivacyPage on what stays in the browser", () => {
  const text = textOf(<PrivacyPage />);
  const items = itemsOf(<PrivacyPage />);

  it("names the two notes about this browser (src/features/settings/deviceNotes.ts)", () => {
    const here = items.find((item) => item.startsWith("Local storage"));
    expect(here).toContain("which assignments were opened here, when you closed the reminder about a backup");
  });

  it("says that what is written in Your own words is neither saved nor sent", () => {
    expect(text).toContain("What you write in the practice Your own words stays on that page. It is neither saved nor sent: only numbers are kept, such as your speed and how long you typed.");
  });

  it("does not promise that Safari clears the data: it may, after seven days of use without a visit", () => {
    expect(text).not.toMatch(/Safari clears/);
    expect(text).toContain("Safari may also clear it when you use Safari for seven days without opening Typid.");
  });

  it("says what a clean start for the next pupil does", () => {
    expect(text).toContain("On the page of an assignment, somebody else can start clean in this browser. Your progress goes into a file first, and syncing is turned off here.");
  });
});

describe("PrivacyPage on syncing", () => {
  const text = textOf(<PrivacyPage />);
  const items = itemsOf(<PrivacyPage />);

  it("no longer promises that nothing ever leaves the browser, now that a learner can choose otherwise", () => {
    expect(text).not.toMatch(/and nowhere else/);
    expect(text).not.toMatch(/no server that could receive it/);
    expect(text).not.toMatch(/never a copy anywhere else/);
    expect(text).toContain("Nothing you do here leaves your device unless you turn on syncing or share something yourself.");
  });

  it("says that syncing is off until the learner turns it on, and that the copy is locked first", () => {
    expect(text).toMatch(/Syncing is off until you turn it on in Settings\s?\./);
    expect(text).toContain("locked on your device before it is sent");
    expect(text).toContain("The key is made from your sync code, which is never sent.");
  });

  it("says what the Vim course keeps, what of it is synced, and what is never saved", () => {
    const here = items.find((item) => item.startsWith("IndexedDB"));
    expect(here).toMatch(/what you know about each command and when it is due for review/);
    expect(here).toMatch(/the slow habits .*, your best results, how you first finished the edit of each day, whether you looked at the keys for these, and the stages you knew already/);
    const holds = items.find((item) => item.startsWith("The copy holds your progress"));
    expect(holds).toMatch(/finished units, commands, habits, best results, how you first finished the edit of each day, and the stages you knew already, but not the place where you stopped in a unit, or a text or a round that you have not finished/);
    expect(items.find((item) => item.startsWith("Local storage"))).toMatch(/the place where you stopped in a unit of the Vim course, a text of the Vim course that you began to work on, as you left it, a round of Vim practice until its result is saved/);
    expect(text).toContain("The keys you press in the Vim box are not saved, only how many there were.");
  });

  it("names everything that is in a copy", () => {
    // Every table that is sent, in words. `kv` is the box of small things: the text last pasted into the test
    // (test.customText) and into practice (practice.ownText), practice choices, and assignments (teacher-assignments, assignment).
    const words: Record<string, string> = {
      results: "your history",
      days: "your history",
      keyStats: "your key statistics",
      pairStats: "your key statistics",
      knowledge: "your key statistics",
      missedWords: "the words you missed",
      texts: "the texts you saved",
      bookmarks: "your places in books",
      scores: "your game scores",
      kv: "the text you last pasted into the test or into practice",
    };
    const holds = items.find((item) => item.startsWith("The copy holds your progress"));
    for (const table of SYNCED_TABLES) {
      expect(words[table], `a table this page does not name: ${table}`).toBeDefined();
      expect(holds).toContain(words[table]);
    }
    expect(holds).toContain("your practice choices");
    expect(holds).toContain("the name on your certificate");
    expect(holds).toContain("The assignments you made as a teacher, or opened as a pupil, are in it too, with their notes.");
    expect(holds).toContain("It does not hold your settings.");
  });

  it("names everything the site keeps for a copy", () => {
    const sql = readFileSync(path.resolve(import.meta.dirname, "../../../migrations/0001_copies.sql"), "utf8");
    const columns = [.../CREATE TABLE copies \(([\s\S]*?)\n\);/.exec(sql)![1].matchAll(/^  (\w+) +(?:TEXT|INTEGER)/gm)].map((m) => m[1]);
    // In words, in the order of the table.
    expect(columns).toEqual(["address", "version", "body", "size", "used_day", "days", "hour", "writes"]);
    expect(text).toContain(
      "For each copy the site keeps: the locked copy and its size, a scrambled form of its address, a version number that goes up with each save, " +
        "the day it was last used, on how many different days it was used, the hour in which it was last saved, and how often it was saved in that hour.",
    );
    expect(text).toContain("It does not keep a name, an email address or an IP address.");
  });

  it("gives the times after which a copy is deleted, as the service does it", () => {
    expect([KEEP_UNUSED_DAYS, KEEP_DAYS]).toEqual([60, 400]);
    expect(text).toContain("A copy that was used on one or two days only is deleted 60 days after the last of them. Any other copy is deleted after 400 days without use.");
  });

  it("says that the code is kept in this browser, and who can see it there", () => {
    expect(text).toContain("While syncing is on, your sync code is kept in this browser. Anyone who uses this browser on this device can see it in Settings.");
    expect(items.find((item) => item.startsWith("Local storage"))).toContain("your sync code while syncing is on");
  });

  it("says how to have the copy deleted, and what stays for how long after that", () => {
    expect(text).toContain("choose Turn sync off in Settings, then Turn off everywhere and delete the copy");
    expect(text).toContain("Turning sync off on one device only does not delete the copy.");
    expect(text).toContain("an empty mark stays for up to 400 days");
    expect(text).toContain("Nothing you did on Typid is in that mark.");
    expect(text).toContain("can bring back deleted data for a few days. The copy is still locked then.");
  });

  it("says that neither erasing a device nor clearing its site data deletes the copy", () => {
    const erasing = text.slice(text.indexOf("Erasing everything Open"), text.indexOf("Links to other sites"));
    expect(erasing).toContain("It deletes all your settings, progress and history from this browser. Clearing the site data for Typid in your browser's own settings does the same.");
    expect(erasing).toContain("Erasing and clearing both turn syncing off on this device. Neither deletes the copy on the site.");
    // "The same" must follow what erasing does, and not how to have the copy deleted.
    expect(erasing.indexOf("does the same")).toBeLessThan(erasing.indexOf("the copy on the site"));
  });

  it("does not call the site plain files only: one small service runs on the server", () => {
    expect(text).toContain("Typid is a set of plain files and one small service for syncing.");
    // The rate limits in wrangler.jsonc: counted by the host for 60 seconds, by IP address.
    expect(readFileSync(path.resolve(import.meta.dirname, "../../../wrangler.jsonc"), "utf8")).toMatch(/"SYNC_LIMIT".*"period": 60/);
    expect(text).toContain("The syncing service counts the requests from each IP address for a minute");
  });

  it("explains what is in a link the learner shares", () => {
    expect(text).toMatch(/after the # sign/);
    expect(text).toContain("Browsers do not send that part to the site.");
  });
});

describe("SOFTWARE_CREDITS", () => {
  const root = path.resolve(import.meta.dirname, "../../..");
  const readJson = (file: string) => JSON.parse(readFileSync(path.join(root, file), "utf8"));

  /** How the licence of a package is written out in the table, by the short name its package.json gives. */
  const LICENCE_NAMES: Record<string, string> = {
    MIT: "MIT License",
    ISC: "ISC License",
    "Apache-2.0": "Apache License 2.0",
  };

  /**
   * Every package whose code reaches the visitor: all of `dependencies`, and Tailwind CSS, a build tool whose
   * base styles are copied into the site's stylesheet.
   */
  const shipped = [...Object.keys(readJson("package.json").dependencies as Record<string, string>), "tailwindcss"];

  it("credits every package the site ships, under the licence the package itself names", () => {
    // dexie, lucide-react, next, react, react-dom, zustand, and tailwindcss: seven packages.
    expect(shipped).toHaveLength(7);
    for (const name of shipped) {
      const credit = SOFTWARE_CREDITS.find((c) => c.packages.includes(name));
      expect(credit, `no credit for ${name}`).toBeDefined();
      const licence = LICENCE_NAMES[readJson(`node_modules/${name}/package.json`).license as string];
      expect(licence, `a licence this test does not know, for ${name}`).toBeDefined();
      expect(credit?.licence.startsWith(licence), `${name} is under the ${licence}`).toBe(true);
    }
  });

  it("credits nothing the site does not ship", () => {
    for (const credit of SOFTWARE_CREDITS) {
      for (const name of credit.packages) expect(shipped).toContain(name);
    }
  });

  it("gives each one an author and a link, and no title twice", () => {
    for (const credit of SOFTWARE_CREDITS) {
      expect(credit.by).not.toBe("");
      expect(credit.url).toMatch(/^https:\/\//);
    }
    const titles = [...CREDITS, ...SOFTWARE_CREDITS].map((c) => `${c.what}:${c.title}`);
    expect(new Set(titles).size).toBe(titles.length);
  });

  it("says that some Lucide icons come from Feather, which has a licence of its own", () => {
    // node_modules/lucide-react/LICENSE: ISC, then "The MIT License (MIT) (for the icons listed above)".
    const lucide = SOFTWARE_CREDITS.find((c) => c.packages.includes("lucide-react"));
    expect(lucide?.by).toContain("Cole Bemis");
    expect(lucide?.licence).toContain("MIT License");
  });
});

describe("CreditsPage", () => {
  const html = renderToStaticMarkup(<CreditsPage />);
  const text = wordsOf(html);

  it("has a row for every content source and every piece of software", () => {
    // 20 content sources (1 word list, 12 books, 7 typefaces) and 7 pieces of software.
    expect(CREDITS).toHaveLength(20);
    expect(SOFTWARE_CREDITS).toHaveLength(7);
    expect(html.match(/<tr /g)).toHaveLength(1 + 20 + 7);
    for (const credit of [...CREDITS, ...SOFTWARE_CREDITS]) {
      expect(text).toContain(credit.title);
      expect(text).toContain(credit.licence);
      expect(html).toContain(`href="${credit.url}"`);
    }
  });

  it("does not promise more than the table holds", () => {
    expect(text).not.toMatch(/every one of them/);
    expect(text).toContain("This page lists them, with each licence and what was changed.");
  });

  it("credits core-js, which Next.js brings along inside its script for old browsers", () => {
    expect(readFileSync("node_modules/next/dist/build/polyfills/polyfill-nomodule.js", "utf8")).toContain("https://github.com/zloirock/core-js");
    expect(text).toContain("Denis Pushkarev");
  });

  it("leads to the full licence texts", () => {
    expect(html).toContain('href="/third-party-licences.txt"');
    expect(existsSync("public/third-party-licences.txt")).toBe(true);
  });

  it("says the icons and the software are other people's work", () => {
    expect(text).toMatch(/the icons and the software[^.]*come from other people's work/);
  });

  /** Every cell of the table's body: its classes and the words a reader sees in it. */
  const cells = [...html.slice(html.indexOf("<tbody")).matchAll(/<(td|th)\b([^>]*)>([\s\S]*?)<\/\1>/g)].map((m) => ({
    className: /class="([^"]*)"/.exec(m[2])?.[1] ?? "",
    // Words for screen readers only take no room in the cell.
    text: wordsOf(m[3].replace(/<span class="sr-only">[\s\S]*?<\/span>/g, "")),
  }));

  it("reads all six cells of every row", () => {
    // 27 rows of 6 cells.
    expect(cells).toHaveLength(27 * 6);
  });

  it("holds on one line only what is short, so no column is as wide as a sentence", () => {
    // Measured in Chromium at 1280 px while the licence could not wrap: "CC BY 3.0,
    // https://creativecommons.org/licenses/by/3.0/" (55 characters) made its column 422 px and the table
    // 1324 px in a 1088 px box. The names of the sites in the Link column may stay on one line:
    // the longest, "tailwindcss.com", is 15 characters.
    for (const cell of cells) {
      if (/\bwhitespace-nowrap\b/.test(cell.className)) expect(cell.text.length, cell.text).toBeLessThanOrEqual(24);
    }
  });

  it("lets a word that is longer than its column break: the web address of a licence", () => {
    // "https://creativecommons.org/licenses/by/3.0/" is 44 characters with no space in it, about 300 px
    // at this size. A cell folds it only if it may break inside a word.
    const long = cells.filter((cell) => cell.text.split(" ").some((word) => word.length > 24));
    expect(long.map((cell) => cell.text)).toEqual(["CC BY 3.0, https://creativecommons.org/licenses/by/3.0/"]);
    for (const cell of long) expect(cell.className, cell.text).toMatch(/\bwrap-anywhere\b/);
  });
});
