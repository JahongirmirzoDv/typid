import { BookOpen, GraduationCap, Keyboard } from "lucide-react";
import { ButtonLink, Kbd } from "@/ui";

/** The 404 page: say what happened, then offer the three places most people want. */
export function NotFoundPage() {
  return (
    <div className="flex flex-1 flex-col items-center justify-center py-16 text-center">
      <p aria-hidden className="flex gap-2 text-4xl sm:text-5xl">
        <Kbd>4</Kbd>
        <Kbd>0</Kbd>
        <Kbd>4</Kbd>
      </p>
      <h1 className="mt-8 text-2xl font-semibold tracking-tight text-text sm:text-3xl">This page is not here</h1>
      <p className="mt-3 max-w-md leading-7 text-sub">
        The link may be old, or the address may have a typo in it. It happens to the best typists. Try one of these
        instead.
      </p>
      <nav aria-label="Places to go" className="mt-8 flex flex-wrap justify-center gap-3">
        <ButtonLink href="/" variant="primary">
          <Keyboard aria-hidden className="size-4" />
          Take a typing test
        </ButtonLink>
        <ButtonLink href="/learn/">
          <GraduationCap aria-hidden className="size-4" />
          Open the course
        </ButtonLink>
        <ButtonLink href="/guide/">
          <BookOpen aria-hidden className="size-4" />
          Read the guides
        </ButtonLink>
      </nav>
    </div>
  );
}
