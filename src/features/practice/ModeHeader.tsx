import { ArrowLeft } from "lucide-react";
import Link from "next/link";
import { pageOf } from "./catalog";

/** The top of a mode's page: the way back, its name and what it is. */
export function ModeHeader({ id }: { id: string }) {
  const mode = pageOf(id);
  if (!mode) return null;
  return (
    <header className="fade-while-typing mb-6 mt-6">
      <Link href="/practice/" className="inline-flex items-center gap-1 rounded-sm text-sm text-sub hover:text-text">
        <ArrowLeft aria-hidden size={14} />
        Practice
      </Link>
      <h1 className="mt-2 text-2xl font-semibold tracking-tight text-text sm:text-3xl">{mode.title}</h1>
      <p className="mt-2 max-w-2xl text-sub">{mode.about}</p>
    </header>
  );
}

/** Under the exercise: who it is for and how to use it. */
export function ModeAbout({ text }: { text: string }) {
  return (
    <section aria-labelledby="mode-about" className="fade-while-typing mb-16 max-w-2xl">
      <h2 id="mode-about" className="text-sm font-medium text-text">
        Who it is for, and how to use it
      </h2>
      <p className="mt-2 text-sm leading-relaxed text-sub">{text}</p>
    </section>
  );
}
