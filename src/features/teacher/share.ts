/** Handing a file or a link over: the device's share sheet, or a download. Call from event handlers only. */

/** Saves a file to the device. */
export function saveFile(file: File): void {
  const url = URL.createObjectURL(file);
  const link = document.createElement("a");
  link.href = url;
  link.download = file.name;
  document.body.append(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 10_000);
}

/** True where the device's share sheet takes this file. */
export function canShareFile(file: File): boolean {
  if (typeof navigator.share !== "function" || typeof navigator.canShare !== "function") return false;
  try {
    return navigator.canShare({ files: [file] });
  } catch {
    return false;
  }
}

/** Opens the share sheet. False when it did not work here; closing it without sharing is no fault. */
export async function openShareSheet(data: ShareData): Promise<boolean> {
  try {
    await navigator.share(data);
    return true;
  } catch (error) {
    const name = (error as { name?: unknown } | null)?.name;
    // InvalidStateError: an earlier share sheet is still open.
    return name === "AbortError" || name === "InvalidStateError";
  }
}
