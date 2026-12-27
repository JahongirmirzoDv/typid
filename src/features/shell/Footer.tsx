import Link from "next/link";

const LINKS = [
  { href: "/guide/", label: "Guides" },
  { href: "/chart/", label: "Finger chart" },
  { href: "/teacher/", label: "For teachers" },
  { href: "/about/", label: "About" },
  { href: "/privacy/", label: "Privacy" },
  { href: "/credits/", label: "Credits" },
];

export function Footer() {
  return (
    <footer className="fade-while-typing no-print mx-auto mt-auto flex w-full max-w-6xl flex-wrap items-center justify-between gap-x-6 gap-y-2 px-4 py-6 text-xs text-sub sm:px-8">
      <p>
        <kbd className="rounded bg-surface px-1.5 py-0.5 font-mono text-[0.7rem] text-text">tab</kbd> then{" "}
        <kbd className="rounded bg-surface px-1.5 py-0.5 font-mono text-[0.7rem] text-text">enter</kbd> restarts ·{" "}
        <kbd className="rounded bg-surface px-1.5 py-0.5 font-mono text-[0.7rem] text-text">esc</kbd> opens the command
        palette
      </p>
      <nav aria-label="Footer" className="flex flex-wrap gap-x-4 gap-y-1">
        {LINKS.map((l) => (
          <Link key={l.href} href={l.href} className="hover:text-text">
            {l.label}
          </Link>
        ))}
      </nav>
      <p>Free forever. No ads, no tracking, no sign-up.</p>
    </footer>
  );
}
