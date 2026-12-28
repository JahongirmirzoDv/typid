"use client";

import { Copy, Mail } from "lucide-react";
import { usePathname } from "next/navigation";
import { useHydrated } from "@/lib/useHydrated";
import { Button } from "@/ui";
import { buttonClass } from "@/ui/Button";
import { toast } from "@/ui/toast";
import { CONTACT_EMAIL, reportHref, reportText } from "./report";
import { absoluteUrl } from "./siteUrl";

/**
 * A link that opens an e-mail about a mistake, with the page and the version
 * filled in, and a button that copies the same for people with no mail program.
 * With `details` these are shown as well. Nothing at all when the site has no
 * address for reports.
 */
export function ReportMistake({ builtOn, details = false }: { builtOn: string; details?: boolean }) {
  const pathname = usePathname();
  // One file is sent for all unknown addresses: which one it was is known only in the browser.
  const path = useHydrated() || details ? pathname : null;
  if (CONTACT_EMAIL === null) return null;
  const email = CONTACT_EMAIL;
  const text = reportText(path, builtOn);

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(`To: ${email}\n\n${text}`);
      toast(`Copied. Paste it into a message to ${email}.`, "success");
    } catch {
      toast(`Copying did not work here. Write to ${email}.`, "error");
    }
  };

  if (!details) {
    return (
      <>
        <a href={reportHref(email, text)} className="hover:text-text">
          Report a mistake
        </a>
        <button type="button" onClick={() => void copy()} className="hover:text-text">
          Copy the details<span className="sr-only"> for a report</span>
        </button>
      </>
    );
  }
  const rows = [
    ["To", email],
    ["Page", absoluteUrl(pathname)],
    ["Version of Typid", builtOn],
  ];
  return (
    <div className="rounded-theme bg-surface p-4">
      <dl className="space-y-1 text-sm">
        {rows.map(([name, value]) => (
          <div key={name} className="flex flex-wrap gap-x-2">
            <dt className="text-sub">{name}</dt>
            <dd className="min-w-0 break-all text-text">{value}</dd>
          </div>
        ))}
      </dl>
      <div className="mt-4 flex flex-wrap gap-2">
        <a href={reportHref(email, text)} className={buttonClass("secondary", "md", "border border-line")}>
          <Mail aria-hidden size={16} />
          Report a mistake
        </a>
        <Button variant="ghost" onClick={() => void copy()}>
          <Copy aria-hidden size={16} />
          Copy the details
        </Button>
      </div>
    </div>
  );
}
