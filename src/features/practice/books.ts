/**
 * Finding your page in a book: the bookmark, the pages that are skipped
 * (`FLAGGED_PAGES`), and checking a fetched book file before it is trusted.
 */
import { FLAGGED_PAGES, type Book } from "@/content/books";

/** True for a page the book mode skips. Pages count from 0. */
export function isFlagged(bookId: string, page: number): boolean {
  return FLAGGED_PAGES[bookId]?.includes(page) ?? false;
}

/**
 * The page to open for a bookmark: that page, or the next one after it that is
 * not skipped. `null` when the book has no such page left (it is finished).
 */
export function pageToType(bookId: string, from: number, pageCount: number): number | null {
  for (let page = Math.max(0, Math.floor(from)); page < pageCount; page++) {
    if (!isFlagged(bookId, page)) return page;
  }
  return null;
}

/** The next page to type after `page`, or `null` at the end of the book. */
export function pageAfter(bookId: string, page: number, pageCount: number): number | null {
  return pageToType(bookId, page + 1, pageCount);
}

/** The page to type before `page`, or `null` at the start of the book. */
export function pageBefore(bookId: string, page: number): number | null {
  for (let p = Math.floor(page) - 1; p >= 0; p--) {
    if (!isFlagged(bookId, p)) return p;
  }
  return null;
}

/** A fetched book file, if it has the shape of one. */
export function parseBook(json: unknown): Book | null {
  if (!json || typeof json !== "object") return null;
  const book = json as Partial<Book>;
  if (!Array.isArray(book.pages) || !book.pages.every((p) => typeof p === "string")) return null;
  return {
    id: String(book.id ?? ""),
    title: String(book.title ?? ""),
    author: String(book.author ?? ""),
    year: Number(book.year ?? 0),
    pages: book.pages,
  };
}
