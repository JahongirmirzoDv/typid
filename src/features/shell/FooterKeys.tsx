"use client";

import { usePathname } from "next/navigation";

function Key({ children }: { children: string }) {
  return <kbd className="rounded bg-surface px-1.5 py-0.5 font-mono text-[0.7rem] text-text">{children}</kbd>;
}

/** The keys that work on every page. On the Vim pages Esc and Tab belong to the practice box, so the other way in is named. */
export function FooterKeys() {
  const inVim = usePathname()?.startsWith("/vim/") ?? false;
  if (inVim) {
    return (
      <p>
        <Key>ctrl</Key> <Key>shift</Key> <Key>p</Key> opens the command palette
      </p>
    );
  }
  return (
    <p>
      <Key>tab</Key> then <Key>enter</Key> restarts · <Key>esc</Key> opens the command palette
    </p>
  );
}
