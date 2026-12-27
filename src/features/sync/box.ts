/**
 * Locks a copy of the learner's progress before it leaves the device, and
 * opens it on another one. AES-256-GCM: without the key a copy can neither be
 * read nor changed without that being noticed.
 *
 * A box is: one byte for its form, 12 random bytes, then the locked contents
 * (JSON, compressed). It travels as text.
 */
import { fromBase64Url, toBase64Url } from "./code";

/** The form of a box. Raise it when the way a box is made changes. */
const FORM = 1;
const IV = 12;

/** The most a box may hold once it is open. A learner with twenty thousand runs stays under a third of it. */
export const OPEN_LIMIT = 24_000_000;

/** Runs bytes through a stream, and stops once more than `limit` has come out: a small box can open to something enormous. */
async function through(bytes: Uint8Array<ArrayBuffer>, stream: CompressionStream | DecompressionStream, limit = Infinity): Promise<Uint8Array<ArrayBuffer>> {
  const reader = (new Blob([bytes]).stream().pipeThrough(stream) as ReadableStream<Uint8Array>).getReader();
  const parts: Uint8Array[] = [];
  let size = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.length;
    if (size > limit) {
      await reader.cancel().catch(() => undefined);
      throw new Error("This box is too large.");
    }
    parts.push(value);
  }
  const out = new Uint8Array(size);
  let at = 0;
  for (const part of parts) {
    out.set(part, at);
    at += part.length;
  }
  return out;
}

/** Locks a value. The same value gives another box every time. */
export async function sealBox(key: CryptoKey, value: unknown): Promise<string> {
  const plain = await through(new TextEncoder().encode(JSON.stringify(value)), new CompressionStream("gzip"));
  const iv = crypto.getRandomValues(new Uint8Array(IV));
  const form = Uint8Array.of(FORM);
  const locked = new Uint8Array(await crypto.subtle.encrypt({ name: "AES-GCM", iv, additionalData: form }, key, plain));
  const box = new Uint8Array(1 + IV + locked.length);
  box.set(form, 0);
  box.set(iv, 1);
  box.set(locked, 1 + IV);
  return toBase64Url(box);
}

/** Opens a box. Throws when the key is not the right one, or the box was changed. */
export async function openBox(key: CryptoKey, text: string): Promise<unknown> {
  const box = fromBase64Url(text);
  if (box.length <= 1 + IV || box[0] !== FORM) throw new Error("This is not a box this version can open.");
  const plain = await crypto.subtle.decrypt({ name: "AES-GCM", iv: box.slice(1, 1 + IV), additionalData: box.slice(0, 1) }, key, box.slice(1 + IV));
  return JSON.parse(new TextDecoder().decode(await through(new Uint8Array(plain), new DecompressionStream("gzip"), OPEN_LIMIT)));
}
