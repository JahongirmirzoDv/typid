"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { HeaderStatus } from "@/features/motivation/HeaderStatus";
import { NAV } from "./nav";

function isActive(pathname: string, href: string): boolean {
  if (href === "/") return pathname === "/";
  return pathname === href || pathname.startsWith(href);
}

export function Header() {
  const pathname = usePathname();
  return (
    // On a phone the navigation takes its own row under the logo and status, so nothing scrolls sideways.
    <header className="no-print mx-auto flex w-full max-w-6xl flex-wrap items-center gap-x-2 gap-y-2 px-4 pt-5 pb-3 sm:flex-nowrap sm:px-8">
      <Link
        href="/"
        className="dim-while-typing mr-auto flex items-center gap-2 rounded-md text-xl font-semibold tracking-tight text-text sm:mr-2"
        aria-label="Typid home"
      >
        <span aria-hidden className="grid h-7 w-7 place-items-center rounded-md bg-main font-mono text-base text-on-main">
          t
        </span>
        <span>typid</span>
      </Link>
      <nav
        aria-label="Main"
        className="fade-while-typing order-last flex w-full items-center justify-between gap-0.5 sm:order-none sm:w-auto sm:flex-1 sm:justify-start sm:gap-1"
      >
        {NAV.map(({ href, label, icon: Icon }) => {
          const active = isActive(pathname, href);
          return (
            <Link
              key={href}
              href={href}
              aria-current={active ? "page" : undefined}
              className={`flex shrink-0 items-center gap-1.5 rounded-md px-2.5 py-1.5 text-sm transition-colors hover:text-text ${
                active ? "text-main" : "text-sub"
              }`}
            >
              <Icon aria-hidden size={17} strokeWidth={2} />
              {/* Icons alone until `lg`: with labels the row is about 950px wide, more than a tablet held upright has. */}
              <span className="hidden lg:inline">{label}</span>
              <span className="sr-only lg:hidden">{label}</span>
            </Link>
          );
        })}
      </nav>
      <HeaderStatus />
    </header>
  );
}
