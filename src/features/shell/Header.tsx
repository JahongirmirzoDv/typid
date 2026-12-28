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
        className="fade-while-typing order-last flex w-full items-center gap-0.5 sm:order-none sm:w-auto sm:flex-1 xl:gap-1"
      >
        {NAV.map(({ href, label, icon: Icon }) => {
          const active = isActive(pathname, href);
          return (
            <Link
              key={href}
              href={href}
              aria-current={active ? "page" : undefined}
              // On a phone the links share the row evenly, so one more of them can never push it off the screen.
              className={`flex flex-1 items-center justify-center gap-1.5 rounded-md px-1 py-1.5 text-sm transition-colors hover:text-text sm:flex-none sm:px-2 xl:px-2.5 ${
                active ? "text-main" : "text-sub"
              }`}
            >
              <Icon aria-hidden size={17} strokeWidth={2} />
              {/*
                Icons alone until `lg`: a tablet held upright has no room for nine labels. From `lg` they fit, with the
                spacing kept tight until `xl`, and with a gear alone for the settings: at 1024px the row then
                fills the page to within a few pixels when the longest streak and level are showing.
              */}
              <span className={href === "/settings/" ? "hidden xl:inline" : "hidden lg:inline"}>{label}</span>
              <span className={`sr-only ${href === "/settings/" ? "xl:hidden" : "lg:hidden"}`}>{label}</span>
            </Link>
          );
        })}
      </nav>
      <HeaderStatus />
    </header>
  );
}
