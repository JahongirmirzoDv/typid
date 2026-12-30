import { ArrowRight } from "lucide-react";
import {
  FINGER_DAYS,
  FLUENCY_DAYS,
  FLUENCY_OFF_PERCENT,
  FLUENCY_ON_PERCENT,
  FLUENCY_WINDOW,
  PLACE_DAYS,
  PLACE_MAX_MS,
} from "@/engine/mastery";
import { REVIEW_INTERVALS_DAYS } from "@/engine/review";
import { ButtonLink } from "@/ui";
import { BUILT_ON } from "./builtOn";
import { OutLink, ProseHeading, ProseList, ProsePage, ProseSection, TextLink } from "./Prose";
import { CONTACT_EMAIL } from "./report";
import { ReportMistake } from "./ReportMistake";
import { SOURCE_URL, TIP_PLACES } from "./support";

/** "three", for the small counts in the mastery rules. */
const WORDS = ["zero", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine"];
const inWords = (n: number) => WORDS[n] ?? String(n);

/**
 * What a Place or Finger light asks for: "on three different days with no miss
 * in between". The days count one by one and need not follow each other; only
 * a miss starts the count again (`countDay` in `src/engine/mastery.ts`).
 */
const daysNeeded = (n: number) => `on ${inWords(n)} different days with no miss in between`;

/** "1, 2, 4, 7, 14 and 30" */
function listOf(numbers: readonly number[]): string {
  if (numbers.length < 2) return numbers.join("");
  return `${numbers.slice(0, -1).join(", ")} and ${numbers[numbers.length - 1]}`;
}

/** What Typid is and how it teaches. */
export function AboutPage() {
  return (
    <ProsePage
      title="About Typid"
      lead="A free school for touch typing. It teaches where every key is and which finger presses it, then gives you practice for all of it."
    >
      <ProseSection title="What Typid is">
        <p>
          Typid takes you from never having touch typed to typing quickly without looking, all in one place. It has a
          step-by-step course, memory exercises for the keyboard itself, a typing test, drills, games and statistics.
        </p>
        <p>
          Most typing sites hand you some text and a timer. Typid starts one step earlier. It makes sure you know the
          keyboard: where each key is, which finger owns it, and how to find it without looking.
        </p>
      </ProseSection>

      <ProseSection title="How it teaches">
        <ProseHeading>The keyboard comes first</ProseHeading>
        <p>
          The first stage has no typing at all. It is a tour of the rows, the home position and the bumps on F and J,
          your eight fingers and the colour each one has. Nothing is timed and nothing is scored. The stage is done
          when you can place all eight home keys, and the fingers that rest on them, on a blank keyboard twice.
        </p>

        <ProseHeading>The same script for every key</ProseHeading>
        <p>New keys arrive two at a time, one for each hand. Every key gets the same short lesson of nine steps.</p>
        <ProseList ordered>
          <li>Warm up with keys you already know.</li>
          <li>Meet the key. It lights up, its finger is coloured, and one line tells you how to reach it.</li>
          <li>Press it a few times with no score.</li>
          <li>Reach and return: out from the home key and back again.</li>
          <li>Do the same with the hints hidden.</li>
          <li>Tell it apart from the keys beside it.</li>
          <li>Mix it with every key you have learned so far.</li>
          <li>Type real words that use only keys you know.</li>
          <li>
            Pass the key check on a blank keyboard: click where the key is, pick its finger, then type it with no
            hints.
          </li>
        </ProseList>

        <ProseHeading>Recall</ProseHeading>
        <p>
          Typing practice alone does not make people remember the keyboard. Even fast typists often cannot say where
          the letters are. So Typid tests your memory directly, in eight short{" "}
          <TextLink href="/recall/">recall exercises</TextLink>. You find a key with the keyboard hidden, place letters
          on a blank keyboard, pick the finger for a key, type every key one finger owns, and more.
        </p>

        <ProseHeading>Three lights for every key</ProseHeading>
        <p>Each key has three lights. They show what you really know about it.</p>
        <ProseList>
          <li>
            <strong className="font-semibold">Place.</strong> You found the key on a blank keyboard in under{" "}
            {inWords(PLACE_MAX_MS / 1000)} seconds, {daysNeeded(PLACE_DAYS)}.
          </li>
          <li>
            <strong className="font-semibold">Finger.</strong> You picked the right finger for it{" "}
            {daysNeeded(FINGER_DAYS)}.
          </li>
          <li>
            <strong className="font-semibold">Fluency.</strong> At least {FLUENCY_ON_PERCENT}% of your last{" "}
            {FLUENCY_WINDOW} presses without hints were right, on {inWords(FLUENCY_DAYS)} different days.
          </li>
        </ProseList>
        <p>
          The days do not have to follow each other. A light can go out again. A miss puts out Place or Finger, and
          the count of days starts again. Fluency goes out when fewer than {FLUENCY_OFF_PERCENT}% of your last{" "}
          {FLUENCY_WINDOW} presses were right, and comes back at {FLUENCY_ON_PERCENT}%.
        </p>
        <p>
          A key counts as learned only when all three are on. The mastery map on the{" "}
          <TextLink href="/stats/">stats page</TextLink> counts them, so knowing the whole keyboard is something you
          can measure.
        </p>

        <ProseHeading>Timed reviews</ProseHeading>
        <p>
          A key you have learned comes back for review after {listOf(REVIEW_INTERVALS_DAYS)} days. If you miss it, it
          goes back to day {REVIEW_INTERVALS_DAYS[0]}. Keys you are starting to forget return by themselves, before
          they are gone.
        </p>

        <ProseHeading>One button</ProseHeading>
        <p>
          Continue builds your session for the day: the keys that are due for review, one new thing, a drill for your
          weakest keys, then real text. It takes about ten to fifteen minutes. You never have to decide what to do
          next. Nothing is locked, though, so you can open any lesson you like.
        </p>
      </ProseSection>

      <ProseSection title="What it cannot do">
        <ProseList>
          <li>
            A web page cannot see your hands. Typid checks what it can: which Shift key you pressed, and whether you
            can pick the right finger in a quiz. The rest is up to you.
          </li>
          <li>The certificate is one you give yourself. Nobody else has checked it.</li>
          <li>
            On a phone, the tests, the recall exercises and the games work with the on-screen keyboard. The typing
            lessons are made for a real keyboard.
          </li>
          <li>
            The course is in English and teaches the QWERTY layout, US and UK. Other layouts work in tests and recall.
          </li>
        </ProseList>
      </ProseSection>

      <ProseSection title="Free, with nothing attached">
        <p>
          Typid is free. There are no ads, no paid extras and no locked lessons. There is no tracking and no
          analytics. There are no accounts, so there is nothing to sign up for and no password to remember.
        </p>
        {SOURCE_URL && (
          <p>
            It is open source as well: anybody can <OutLink href={SOURCE_URL}>read the code</OutLink> and check that this
            is true.
          </p>
        )}
        <p>
          Would you like to help? The <TextLink href="/support/">support page</TextLink> says how
          {TIP_PLACES.length > 0 && ", with a tip or without one"}.
        </p>
      </ProseSection>

      <ProseSection title="Where your progress is kept">
        <p>
          Because there are no accounts, your settings, your progress and your history are saved in your own browser,
          on this device.
        </p>
        <p>
          That has a price. A browser can clear what it has saved, and your progress does not follow you to another
          device by itself. If you use more than one, turn on syncing in the{" "}
          <TextLink href="/settings/#settings-data">settings</TextLink>. You get a secret code that joins your devices,
          and your progress is locked before it is sent. If you use only one, download a backup file there now and then.
          You can restore it in any browser. The <TextLink href="/privacy/">privacy page</TextLink> explains
          exactly what is saved.
        </p>
      </ProseSection>

      <ProseSection title="What it is made from">
        <p>
          All the lesson text, guides, code snippets, themes and drawings were made for Typid. The word lists, the book
          passages, the typefaces, the icons and the software underneath come from openly licensed sources. They are
          listed on the <TextLink href="/credits/">credits page</TextLink>.
        </p>
      </ProseSection>

      {CONTACT_EMAIL && (
        <ProseSection title="Did you find a mistake?">
          <p>
            Please report it by email. The page and the version of Typid are filled in for you. You can read and change
            everything in the email before you send it. If the mistake is on another page, use the link at the foot of that page.
          </p>
          <ReportMistake builtOn={BUILT_ON} details />
        </ProseSection>
      )}

      <div className="flex flex-wrap gap-3">
        <ButtonLink href="/learn/" variant="primary" size="lg">
          Start learning
          <ArrowRight aria-hidden className="size-4" />
        </ButtonLink>
        <ButtonLink href="/guide/" size="lg">
          Read the guides
        </ButtonLink>
      </div>
    </ProsePage>
  );
}
