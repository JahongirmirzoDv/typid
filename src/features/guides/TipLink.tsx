import { Heart } from "lucide-react";
import Link from "next/link";
import { TIP_PLACES } from "./support";

/**
 * The button on the main page for people who want to give a tip. It leads to
 * the page about helping and not straight to the other site, because that page
 * says that nobody has to, and that young people should ask a parent first.
 */
export function TipLink() {
  if (TIP_PLACES.length === 0) return null;
  return (
    <Link
      href="/support/"
      className="fade-while-typing mx-auto flex items-center gap-2 rounded-theme bg-surface px-4 py-2 text-sm text-text hover:bg-surface-2 hover:text-main"
    >
      <Heart aria-hidden size={16} className="shrink-0 text-main" />
      Do you like Typid? Give a tip
    </Link>
  );
}
