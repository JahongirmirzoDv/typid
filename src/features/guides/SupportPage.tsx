import { ArrowRight, ExternalLink, Heart } from "lucide-react";
import { ButtonLink } from "@/ui";
import { OutLink, ProseList, ProsePage, ProseSection, TextLink } from "./Prose";
import { CONTACT_EMAIL } from "./report";
import { SOURCE_URL, TIP_PLACES } from "./support";

/** How to help Typid. What the owner has not set up in `.env.production` is not spoken of. */
export function SupportPage() {
  return (
    <ProsePage title="Support Typid" lead="Typid is free for everybody. If it helps you, here is how you can help it.">
      {TIP_PLACES.length > 0 && (
        <ProseSection title="Give a tip">
          <p>
            You can say thank you with a little money. It goes to the person who makes Typid. Nobody has to, and a tip
            changes nothing here: no lesson, game or badge is kept back for people who pay.
          </p>
          <p>You pay on the other site, not here. If you are under 18, ask a parent first.</p>
          <ul className="space-y-3">
            {TIP_PLACES.map(({ href, name, about }) => (
              <li key={href}>
                <a
                  href={href}
                  target="_blank"
                  rel="noreferrer noopener"
                  className="flex items-center gap-4 rounded-theme bg-surface px-4 py-3 hover:bg-surface-2"
                >
                  <Heart aria-hidden className="size-5 shrink-0 text-main" />
                  <span className="min-w-0 flex-1">
                    <span className="block font-medium text-text">{name}</span>
                    {about && <span className="block text-sm text-sub">{about}</span>}
                  </span>
                  <ExternalLink aria-hidden className="size-4 shrink-0 text-sub" />
                  <span className="sr-only"> (opens in a new tab)</span>
                </a>
              </li>
            ))}
          </ul>
        </ProseSection>
      )}

      <ProseSection title={TIP_PLACES.length > 0 ? "Help without paying" : "What you can do"}>
        <ProseList>
          <li>Tell somebody who still looks at the keys while typing.</li>
          <li>
            Do you teach? Use Typid with your class. The <TextLink href="/teacher/">page for teachers</TextLink> shows
            how to send lessons and collect the results.
          </li>
          {CONTACT_EMAIL && (
            <li>Did you find a mistake? Go to the page it is on, and choose Report a mistake at its foot.</li>
          )}
          {SOURCE_URL && (
            <li>
              Did you find a mistake{CONTACT_EMAIL && " and have a GitHub account"}?{" "}
              <OutLink href={`${SOURCE_URL}/issues/new/choose`}>Tell us on GitHub</OutLink>.{" "}
              {!CONTACT_EMAIL && "You need an account there. "}Please leave out your full name and your school: everybody
              can read what you write there.
            </li>
          )}
          {SOURCE_URL && (
            <li>
              Do you write code? Typid is open source. <OutLink href={SOURCE_URL}>Read the code</OutLink>, learn from it,
              or make it better.
            </li>
          )}
        </ProseList>
      </ProseSection>

      <div>
        <ButtonLink href="/learn/" size="lg">
          Back to the course
          <ArrowRight aria-hidden className="size-4" />
        </ButtonLink>
      </div>
    </ProsePage>
  );
}
