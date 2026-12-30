import Link from "next/link";
import { BUILT_ON } from "@/features/guides/builtOn";
import { CONTACT_EMAIL } from "@/features/guides/report";
import { ReportMistake } from "@/features/guides/ReportMistake";
import { FooterKeys } from "./FooterKeys";

const LINKS = [
  { href: "/guide/", label: "Guides" },
  { href: "/chart/", label: "Finger chart" },
  { href: "/teacher/", label: "For teachers" },
  { href: "/about/", label: "About" },
  { href: "/support/", label: "Support Typid" },
  { href: "/privacy/", label: "Privacy" },
  { href: "/credits/", label: "Credits" },
];

export function Footer() {
  return (
    <footer className="fade-while-typing no-print mx-auto mt-auto flex w-full max-w-6xl flex-wrap items-center justify-between gap-x-6 gap-y-2 px-4 py-6 text-xs text-sub sm:px-8">
      <FooterKeys />
      <nav aria-label="Footer" className="flex flex-wrap gap-x-4 gap-y-1">
        {LINKS.map((l) => (
          <Link key={l.href} href={l.href} className="hover:text-text">
            {l.label}
          </Link>
        ))}
        {CONTACT_EMAIL && <ReportMistake builtOn={BUILT_ON} />}
      </nav>
      <p>Free forever. No ads, no tracking, no sign-up.</p>
    </footer>
  );
}
