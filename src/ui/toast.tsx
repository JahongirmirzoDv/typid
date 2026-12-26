"use client";

import { create } from "zustand";

interface ToastItem {
  id: number;
  text: string;
  tone: "info" | "success" | "error";
}

interface ToastStore {
  items: ToastItem[];
  push(text: string, tone?: ToastItem["tone"]): void;
  dismiss(id: number): void;
}

let nextId = 1;

const useToasts = create<ToastStore>((set, get) => ({
  items: [],
  push: (text, tone = "info") => {
    const id = nextId++;
    set({ items: [...get().items, { id, text, tone }] });
    window.setTimeout(() => get().dismiss(id), 4500);
  },
  dismiss: (id) => set({ items: get().items.filter((t) => t.id !== id) }),
}));

/** Shows a short message at the bottom of the screen. Call from event handlers. */
export function toast(text: string, tone: ToastItem["tone"] = "info"): void {
  useToasts.getState().push(text, tone);
}

/** Renders the messages; mounted once in the root layout. */
export function Toaster() {
  const items = useToasts((s) => s.items);
  return (
    <div aria-live="polite" className="no-print pointer-events-none fixed inset-x-0 bottom-4 z-50 flex flex-col items-center gap-2 px-4">
      {items.map((t) => (
        <div
          key={t.id}
          className={`pointer-events-auto rounded-theme border bg-surface px-4 py-2 text-sm shadow-lg ${
            t.tone === "error" ? "border-error text-error" : t.tone === "success" ? "border-success text-text" : "border-line text-text"
          }`}
        >
          {t.text}
        </div>
      ))}
    </div>
  );
}
