import { ChevronRight } from "lucide-react";
import Link from "next/link";
import { GROUPS, entriesOfGroup, hrefOf } from "./catalog";

/**
 * Every practice mode as a plain link, closed until asked for. It is in the
 * page as it is sent, so a mode can be found while the hub still shows only
 * the four cards for beginners.
 */
export function AllModes() {
  return (
    <details className="group mb-16">
      <summary className="inline-flex cursor-pointer list-none items-center gap-2 rounded-sm text-sm font-medium text-text hover:text-main [&::-webkit-details-marker]:hidden">
        <ChevronRight aria-hidden size={16} className="group-open:rotate-90" />
        All practice modes
      </summary>
      <div className="mt-5 grid gap-x-8 gap-y-6 sm:grid-cols-2 lg:grid-cols-5">
        {GROUPS.map((group) => (
          <div key={group.id}>
            <h2 className="text-sm text-sub">{group.title}</h2>
            <ul className="mt-2 flex flex-col">
              {entriesOfGroup(group.id).map((entry) => (
                <li key={entry.id}>
                  {/* Thirty pages are not worth fetching for a list that is rarely opened. */}
                  <Link href={hrefOf(entry)} prefetch={false} className="inline-block rounded-sm py-1 text-sm text-text hover:text-main">
                    {entry.title}
                  </Link>
                </li>
              ))}
            </ul>
          </div>
        ))}
      </div>
    </details>
  );
}
