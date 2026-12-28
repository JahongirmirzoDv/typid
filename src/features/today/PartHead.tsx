import type { ReactNode } from "react";

/** The heading of a running part: what it is, and one or two lines about it. */
export function PartHead({ kicker, title, children }: { kicker: string; title: string; children?: ReactNode }) {
  return (
    <div className="dim-while-typing mx-auto flex w-full max-w-3xl flex-col gap-2 text-center">
      <p className="text-sm font-medium text-main">{kicker}</p>
      <h2 className="text-2xl font-semibold tracking-tight text-text sm:text-3xl">{title}</h2>
      {children && <div className="text-balance text-base text-sub sm:text-lg">{children}</div>}
    </div>
  );
}

export function Waiting({ children }: { children: string }) {
  return (
    <p role="status" className="py-16 text-center text-sub">
      {children}
    </p>
  );
}
