"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { NAV } from "./nav";

function isActive(pathname: string, href: string): boolean {
  if (href === "/") return pathname === "/";
  return pathname === href || pathname.startsWith(href);
}

export function Header() {
  const pathname = usePathname();
  return (
    <header className="no-print mx-auto flex w-full max-w-6xl items-center gap-2 px-4 pt-5 pb-3 sm:px-8">
      <Link
        href="/"
        className="dim-while-typing mr-2 flex items-center gap-2 rounded-md text-xl font-semibold tracking-tight text-text"
        aria-label="Typid home"
      >
        <span aria-hidden className="grid h-7 w-7 place-items-center rounded-md bg-main font-mono text-base text-on-main">
          t
        </span>
        <span>typid</span>
      </Link>
      <nav aria-label="Main" className="fade-while-typing flex flex-1 items-center gap-0.5 overflow-x-auto sm:gap-1">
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
              <span className="hidden md:inline">{label}</span>
              <span className="sr-only md:hidden">{label}</span>
            </Link>
          );
        })}
      </nav>
    </header>
  );
}
