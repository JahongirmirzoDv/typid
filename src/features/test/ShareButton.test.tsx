// @vitest-environment jsdom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { SITE_URL } from "@/features/guides/site";
import { Toaster } from "@/ui";
import { ShareButton } from "./ShareButton";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let host: HTMLDivElement;
let root: Root;

/** The canvases a picture was drawn on, and the words drawn on each. */
let canvases: { width: number; height: number; words: string[] }[] = [];
/** What `canvas.toBlob` hands back: a picture, or `null` when the browser cannot make one. */
let picture: Blob | null = new Blob(["png"], { type: "image/png" });
/** Set to hold `toBlob` back until the test lets it go. */
let holdBlob: ((go: () => void) => void) | null = null;
/** Every file the page tried to download: its name and where the link pointed. */
let downloads: { name: string; href: string }[] = [];

const button = () => host.querySelector("button") as HTMLButtonElement;
const toasts = () => [...host.querySelectorAll('[aria-live="polite"] > div')].map((t) => t.textContent ?? "");

function show(figures = { wpm: 62, accuracy: 97 as number | null }, typeLabel = "time 30 · top 200") {
  act(() =>
    root.render(
      <>
        <ShareButton figures={figures} typeLabel={typeLabel} />
        <Toaster />
      </>,
    ),
  );
}

/** Presses the button and lets the picture be made and handed over. */
async function press() {
  await act(async () => {
    button().click();
    // A few turns: the fonts, the picture, the share sheet.
    for (let i = 0; i < 10; i++) await Promise.resolve();
  });
}

function stubShare(can: boolean, share: (data: ShareData) => Promise<void> = () => Promise.resolve()) {
  const canShare = vi.fn((_data?: ShareData) => can);
  const shareFn = vi.fn(share);
  Object.defineProperty(navigator, "canShare", { configurable: true, value: canShare });
  Object.defineProperty(navigator, "share", { configurable: true, value: shareFn });
  return { canShare, share: shareFn };
}

const NO_SHARE = "Your result is saved as a picture. Look in your downloads.";

beforeEach(() => {
  vi.useFakeTimers();
  canvases = [];
  downloads = [];
  picture = new Blob(["png"], { type: "image/png" });
  holdBlob = null;

  // jsdom has no canvas: a stand-in that notes its size and the words drawn on it.
  vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockImplementation(function (this: HTMLCanvasElement) {
    const entry = { width: this.width, height: this.height, words: [] as string[] };
    canvases.push(entry);
    const noop = () => undefined;
    return {
      save: noop,
      restore: noop,
      beginPath: noop,
      roundRect: noop,
      rect: noop,
      fill: noop,
      stroke: noop,
      fillRect: noop,
      fillText: (text: string) => void entry.words.push(text),
      measureText: (text: string) => ({ width: text.length * 10 }),
    } as unknown as CanvasRenderingContext2D;
  } as unknown as HTMLCanvasElement["getContext"]);
  vi.spyOn(HTMLCanvasElement.prototype, "toBlob").mockImplementation((done: BlobCallback) => {
    const go = () => done(picture);
    if (holdBlob) holdBlob(go);
    else go();
  });
  URL.createObjectURL = vi.fn(() => "blob:picture");
  URL.revokeObjectURL = vi.fn();
  vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(function (this: HTMLAnchorElement) {
    downloads.push({ name: this.download, href: this.href });
  });

  host = document.createElement("div");
  document.body.append(host);
  root = createRoot(host);
});

afterEach(() => {
  // Let every message still on screen go, so the next test starts with none.
  act(() => void vi.advanceTimersByTime(60_000));
  act(() => root.unmount());
  host.remove();
  vi.useRealTimers();
  vi.restoreAllMocks();
  delete (navigator as { share?: unknown }).share;
  delete (navigator as { canShare?: unknown }).canShare;
});

describe("ShareButton", () => {
  it("is a real button that says what it does", () => {
    show();
    expect(button().tagName).toBe("BUTTON");
    expect(button().type).toBe("button");
    expect(button().textContent).toBe("Share");
    // The spoken name starts with the word on the button, so voice control finds it too.
    expect(button().getAttribute("aria-label")).toBe("Share this result as a picture");
    expect(button().disabled).toBe(false);
  });

  it("makes no picture until it is pressed", () => {
    stubShare(true);
    show();
    expect(canvases).toHaveLength(0);
  });

  it("shares a 1200 by 630 PNG of the result with the words, where files can be shared", async () => {
    const { canShare, share } = stubShare(true);
    show();
    await press();

    expect(canvases).toHaveLength(1);
    expect(canvases[0]).toMatchObject({ width: 1200, height: 630 });
    expect(canvases[0].words).toEqual(expect.arrayContaining(["62", "wpm", "97%", "time 30 · top 200", "typid"]));

    expect(share).toHaveBeenCalledTimes(1);
    const data = share.mock.calls[0][0];
    expect(Object.keys(data).sort()).toEqual(["files", "text", "title"]);
    expect(data.title).toBe("My typing speed on Typid");
    expect(data.text).toBe(`I typed 62 WPM with 97% accuracy on Typid. ${SITE_URL}`);
    expect(data.files).toHaveLength(1);
    const file = data.files?.[0] as File;
    expect(file).toBeInstanceOf(File);
    expect(file.name).toBe("typid-62-wpm.png");
    expect(file.type).toBe("image/png");
    expect(file.size).toBe(picture?.size);

    // The question put to the browser is about that same file.
    expect(canShare).toHaveBeenCalledWith({ files: [file] });
    expect(downloads).toEqual([]);
    expect(toasts()).toEqual([]);
  });

  it("downloads the picture and says so, where files cannot be shared", async () => {
    const { share } = stubShare(false);
    show();
    await press();

    expect(share).not.toHaveBeenCalled();
    expect(downloads).toEqual([{ name: "typid-62-wpm.png", href: "blob:picture" }]);
    expect(URL.createObjectURL).toHaveBeenCalledWith(picture);
    expect(toasts()).toEqual([NO_SHARE]);
    // The link was only a way to start the download: it is not left on the page.
    expect(document.querySelector("a[download]")).toBeNull();
  });

  it("downloads the picture in a browser with no share sheet at all", async () => {
    expect("share" in navigator).toBe(false);
    show();
    await press();
    expect(downloads).toEqual([{ name: "typid-62-wpm.png", href: "blob:picture" }]);
    expect(toasts()).toEqual([NO_SHARE]);
  });

  it("stays quiet when the learner closes the share sheet", async () => {
    const { share } = stubShare(true, () => Promise.reject(new DOMException("Share canceled", "AbortError")));
    show();
    await press();
    expect(share).toHaveBeenCalledTimes(1);
    expect(toasts()).toEqual([]);
    expect(downloads).toEqual([]);
  });

  it("saves the picture instead when sharing fails for any other reason", async () => {
    stubShare(true, () => Promise.reject(new DOMException("Not allowed", "NotAllowedError")));
    show();
    await press();
    expect(downloads).toEqual([{ name: "typid-62-wpm.png", href: "blob:picture" }]);
    expect(toasts()).toEqual(["Sharing did not work here. Your result is saved as a picture instead. Look in your downloads."]);
  });

  it("says so when the picture cannot be made, and shares nothing", async () => {
    const { share } = stubShare(true);
    picture = null;
    show();
    await press();
    expect(share).not.toHaveBeenCalled();
    expect(downloads).toEqual([]);
    expect(toasts()).toEqual(["The picture could not be made. Please try again."]);
  });

  it("leaves accuracy out of the words and the picture for zen", async () => {
    const { share } = stubShare(true);
    show({ wpm: 48, accuracy: null }, "zen");
    await press();
    expect(share.mock.calls[0][0].text).toBe(`I typed 48 WPM on Typid. ${SITE_URL}`);
    expect(canvases[0].words).not.toContain("accuracy");
  });

  it("keeps focus on the button when the share sheet has taken it away", async () => {
    stubShare(true, () => {
      // A share sheet takes focus; when it closes the page may be left with none.
      (document.activeElement as HTMLElement | null)?.blur();
      return Promise.resolve();
    });
    show();
    button().focus();
    await press();
    expect(document.activeElement).toBe(button());
  });

  it("does not pull focus back from somewhere the learner has moved it", async () => {
    const other = document.createElement("button");
    document.body.append(other);
    stubShare(true, () => {
      other.focus();
      return Promise.resolve();
    });
    show();
    button().focus();
    await press();
    expect(document.activeElement).toBe(other);
    other.remove();
  });

  it("makes one picture at a time, however often it is pressed", async () => {
    const { share } = stubShare(true);
    let letGo: () => void = () => undefined;
    holdBlob = (go) => (letGo = go);
    show();
    await press();
    await press();
    expect(canvases).toHaveLength(1);
    expect(share).not.toHaveBeenCalled();

    await act(async () => {
      letGo();
      for (let i = 0; i < 10; i++) await Promise.resolve();
    });
    expect(share).toHaveBeenCalledTimes(1);

    // Once that one is done the button works again.
    holdBlob = null;
    await press();
    expect(share).toHaveBeenCalledTimes(2);
  });

  it("works again after a share sheet that never reports back", async () => {
    const { share } = stubShare(true, () => new Promise(() => undefined));
    show();
    await press();
    expect(share).toHaveBeenCalledTimes(1);

    share.mockImplementation(() => Promise.resolve());
    await press();
    expect(share).toHaveBeenCalledTimes(2);
    expect(toasts()).toEqual([]);
  });

  it("stays quiet when a share sheet is already open", async () => {
    stubShare(true, () => Promise.reject(new DOMException("An earlier share has not yet completed", "InvalidStateError")));
    show();
    await press();
    expect(downloads).toEqual([]);
    expect(toasts()).toEqual([]);
  });

  it("asks no other site for anything", async () => {
    const fetchSpy = vi.fn();
    vi.stubGlobal("fetch", fetchSpy);
    stubShare(true);
    show();
    await press();
    expect(fetchSpy).not.toHaveBeenCalled();
    vi.unstubAllGlobals();
  });
});
