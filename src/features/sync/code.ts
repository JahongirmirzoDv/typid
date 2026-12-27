/**
 * The code that joins two devices, and what is made from it.
 *
 * The code is a secret made on the learner's device: 100 random bits, written
 * as 20 letters and digits, and 4 more that catch a typing mistake. There is
 * no account behind it. Whoever has the code has the progress, and nobody can
 * bring back a code that was lost.
 *
 * Two things are made from it, and neither leads back to it or to the other:
 * the address the copy is kept under, which the server sees, and the key the
 * copy is locked with, which never leaves the device.
 */

/** Crockford's alphabet: no I, L, O or U, which are read as 1, 1, 0 and V. */
const ALPHABET = "0123456789ABCDEFGHJKMNPQRSTVWXYZ";
const SECRET = 20;
const CHECK = 4;
export const CODE_LENGTH = SECRET + CHECK;

const utf8 = (text: string) => new TextEncoder().encode(text);

export function toBase64Url(bytes: Uint8Array): string {
  let binary = "";
  for (let i = 0; i < bytes.length; i += 0x8000) binary += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

export function fromBase64Url(text: string): Uint8Array<ArrayBuffer> {
  const binary = atob(text.replace(/-/g, "+").replace(/_/g, "/"));
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
  return bytes;
}

/** One letter for each byte. 256 is a multiple of 32, so every letter is as likely as any other. */
const letters = (bytes: Uint8Array) => Array.from(bytes, (byte) => ALPHABET[byte & 31]).join("");

async function checkLetters(secret: string): Promise<string> {
  const digest = await crypto.subtle.digest("SHA-256", utf8(`typid sync code ${secret}`));
  return letters(new Uint8Array(digest, 0, CHECK));
}

/** A new code: 24 letters and digits. Show it with `formatCode`. */
export async function newCode(): Promise<string> {
  const secret = letters(crypto.getRandomValues(new Uint8Array(SECRET)));
  return secret + (await checkLetters(secret));
}

/** The code in groups of four, for reading aloud and copying by hand. */
export function formatCode(code: string): string {
  return code.match(/.{1,4}/g)?.join("-") ?? "";
}

export type ParsedCode = { ok: true; code: string } | { ok: false; reason: "length" | "typo" };

/** Reads a code the way people type one: small letters, spaces, dashes, O for 0. */
export async function parseCode(text: string): Promise<ParsedCode> {
  const code = text.toUpperCase().replace(/[^0-9A-Z]/g, "").replace(/O/g, "0").replace(/[IL]/g, "1").replace(/U/g, "V");
  if (code.length !== CODE_LENGTH) return { ok: false, reason: "length" };
  const secret = code.slice(0, SECRET);
  return code.slice(SECRET) === (await checkLetters(secret)) ? { ok: true, code } : { ok: false, reason: "typo" };
}

/** What an address looks like: 32 bytes. The server checks requests against the same form. */
export const ADDRESS_FORM = /^[A-Za-z0-9_-]{43}$/;

export interface SyncKeys {
  /** Sent to the server with every request. It says which copy, and proves the right to it. */
  address: string;
  /** Locks and unlocks the copy. Stays here. */
  key: CryptoKey;
}

export async function deriveKeys(code: string): Promise<SyncKeys> {
  const secret = await crypto.subtle.importKey("raw", utf8(code.slice(0, SECRET)), "HKDF", false, ["deriveBits", "deriveKey"]);
  const made = (info: string) => ({ name: "HKDF", hash: "SHA-256", salt: utf8("typid sync 1"), info: utf8(info) });
  const [address, key] = await Promise.all([
    crypto.subtle.deriveBits(made("address"), secret, 256),
    crypto.subtle.deriveKey(made("box"), secret, { name: "AES-GCM", length: 256 }, false, ["encrypt", "decrypt"]),
  ]);
  return { address: toBase64Url(new Uint8Array(address)), key };
}
