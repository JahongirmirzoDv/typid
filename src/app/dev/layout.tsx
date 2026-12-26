import type { ReactNode } from "react";
import { notFound } from "next/navigation";

/**
 * Wraps every page under /dev/. Those pages are for reviewing parts of Typid
 * while working on it, so they show on the development server only. In the
 * build that ships, each of them is the "Page not found" screen instead.
 */
export default function DevLayout({ children }: { children: ReactNode }) {
  if (process.env.NODE_ENV !== "development") notFound();
  return children;
}
