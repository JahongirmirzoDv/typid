/**
 * What the settings page says about the stored data, checked against what is
 * true of data kept in a browser. The page is drawn as it is prerendered.
 */
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { DataRows } from "./DataRows";

/** The words of the page as a reader sees them: no tags, single spaces. */
const text = renderToStaticMarkup(<DataRows />)
  .replace(/<[^>]+>/g, " ")
  .replace(/&#x27;/g, "'")
  .replace(/\s+/g, " ");

describe("the note on where the data is kept", () => {
  it("does not promise that nobody else can see the data", () => {
    // Local storage and IndexedDB belong to the browser, not to a person: whoever opens Typid in this
    // browser gets the same settings, progress and history. There is no account and no password.
    expect(text).not.toMatch(/nobody else/i);
    expect(text).not.toMatch(/no one else/i);
  });

  it("says who can see it: other websites cannot, anyone who uses this browser can", () => {
    expect(text).toContain(
      "Other websites cannot read them, but anyone who uses this browser on this device can open Typid and see them.",
    );
  });

  it("still says where the data is, that it stays behind, and that a browser can clear it", () => {
    expect(text).toContain("Your settings, your progress and your history are saved in this browser.");
    expect(text).toContain("They do not follow you to another browser or device unless you turn on syncing below.");
    expect(text).toContain("Browsers can clear saved data:");
    expect(text).toContain("A backup file is the sure way to keep it.");
  });

  it("does not say that Safari clears it for sure: a site on the home screen is counted in another way", () => {
    expect(text).toContain("Safari may also clear it when you use Safari for seven days without opening Typid.");
  });
});
