"use client";

import {
  ArrowRight,
  Clock,
  Dumbbell,
  GraduationCap,
  HardDrive,
  Keyboard,
  LockOpen,
  RotateCcw,
  Target,
  type LucideIcon,
} from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useId, useRef, useState, type ReactNode } from "react";
import { unitMeta } from "@/content/curriculum";
import { PhoneCard } from "@/features/learn/PhoneCard";
import { useCourse } from "@/features/learn/useCourse";
import { completeRun } from "@/features/progress/complete";
import { toSeries, type RunSeries } from "@/features/test/chart";
import { RunChart } from "@/features/test/RunChart";
import type { FinishedRun } from "@/features/typing";
import { useProgress, type Profile } from "@/store/progress";
import { useSettings } from "@/store/settings";
import { useUi } from "@/store/ui";
import { Button, ButtonLink, Card, Kbd, Stat, toast } from "@/ui";
import { Placement } from "./Placement";
import {
  CHOICES,
  choiceFor,
  describeStart,
  placementMode,
  placementSeconds,
  profileForKey,
  recommendStart,
  startHref,
  suggestTarget,
  type PlacementSeconds,
  type StartPlace,
} from "./start";

/** The profiles that take a placement test. */
type Tested = Exclude<Profile, "new">;

type View =
  /** Decided by what is saved: the question for a new visitor, their choice for everyone else. */
  | { kind: "auto" }
  /** The question again, because "Change" was pressed. */
  | { kind: "question" }
  | { kind: "welcome" }
  | { kind: "placement"; profile: Tested; seconds: PlacementSeconds; seed: string }
  /** `wpm` is null when the test was skipped. */
  | { kind: "result"; profile: Tested; wpm: number | null; accuracy: number | null; series: RunSeries | null };

/** Every screen of the flow sits in the same column, so nothing jumps sideways between them. */
const SCREEN = "mx-auto w-full max-w-3xl pb-16 pt-8 sm:pt-14";
const TEXT_LINK = "rounded text-text underline decoration-line underline-offset-4 hover:text-main hover:decoration-main";

/** The "Your data" section of the settings page: restoring a backup, and "I have a code" for syncing. */
const DATA_SETTINGS = "/settings/#settings-data";

/** Keys pressed this soon after a screen appears are the tail of what came before, not a choice. */
const ENTER_GRACE_MS = 500;

const DATE = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "long", year: "numeric" });

function newSeed(): string {
  return Math.random().toString(36).slice(2, 10);
}

/** True while the command palette or a dialog owns the keyboard. */
function pageBusy(): boolean {
  return useUi.getState().paletteOpen || document.querySelector("dialog[open]") !== null;
}

/** "1" for the key in the Digit1 or Numpad1 position, so the number row works on any layout. */
function digitOf(code: string): string {
  return /^(?:Digit|Numpad)([1-3])$/.exec(code)?.[1] ?? "";
}

/**
 * Saves the answer and the target speed that goes with it. Nothing else is
 * touched: lessons, stars, results and a baseline measured earlier all stay.
 */
function saveStart(profile: Profile, measuredWpm: number | null, at: number): void {
  const progress = useProgress.getState();
  const baseline = measuredWpm ?? progress.placementWpm;
  progress.setProfile(profile, at, baseline);
  useSettings.getState().set("targetWpm", suggestTarget(profile, baseline));
}

/** Runs `action` when Enter is pressed anywhere that is not itself a control. */
function useEnter(action: () => void): void {
  const latest = useRef(action);
  useEffect(() => {
    latest.current = action;
  });

  useEffect(() => {
    const shownAt = performance.now();
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key !== "Enter" || e.repeat || e.ctrlKey || e.metaKey || e.altKey || e.shiftKey) return;
      if (performance.now() - shownAt < ENTER_GRACE_MS || pageBusy()) return;
      // On a button or link, Enter already means "press this".
      const target = e.target instanceof Element ? e.target : null;
      if (target?.closest("button, a, input, textarea, select, summary")) return;
      e.preventDefault();
      latest.current();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);
}

/** The title of a screen. It takes focus when the screen replaces another, so the change is announced. */
function Title({ eyebrow, focus, id, children }: { eyebrow: string; focus: boolean; id?: string; children: ReactNode }) {
  const ref = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    if (focus) ref.current?.focus({ preventScroll: true });
  }, [focus]);

  return (
    <>
      <p className="text-sm font-medium text-main">{eyebrow}</p>
      <h1
        id={id}
        ref={ref}
        tabIndex={-1}
        // A heading is not a control: it holds focus only so a screen reader starts here.
        style={{ outline: "none" }}
        className="mt-1 text-2xl font-semibold tracking-tight text-text sm:text-3xl"
      >
        {children}
      </h1>
    </>
  );
}

/** A speed inside a sentence. */
function Wpm({ value }: { value: number }) {
  return (
    <span className="whitespace-nowrap text-text">
      <span className="font-mono tabular-nums">{value}</span> wpm
    </span>
  );
}

/** The one question, with its three answers. */
function Question({
  current,
  ready,
  focus,
  onChoose,
  onKeep,
}: {
  /** The answer already saved, when this is a change of mind. */
  current: Profile | null;
  /** False until saved progress has loaded; the answers stay out of sight until then. */
  ready: boolean;
  focus: boolean;
  onChoose(profile: Profile): void;
  /** Leaves without changing anything. Only offered when there is an answer to keep. */
  onKeep: (() => void) | null;
}) {
  const [selected, setSelected] = useState<Profile | null>(null);
  const buttons = useRef<Partial<Record<Profile, HTMLButtonElement | null>>>({});
  const headingId = useId();

  const latest = useRef({ selected, ready, onChoose });
  useEffect(() => {
    latest.current = { selected, ready, onChoose };
  });

  // 1, 2 and 3 choose an answer; Enter confirms it.
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const now = latest.current;
      if (!now.ready || e.repeat || e.ctrlKey || e.metaKey || e.altKey || pageBusy()) return;
      const target = e.target instanceof Element ? e.target : null;
      if (target?.closest("input, textarea, select, [contenteditable]")) return;

      const profile = profileForKey(e.key) ?? profileForKey(digitOf(e.code));
      if (profile) {
        e.preventDefault();
        setSelected(profile);
        buttons.current[profile]?.focus();
        return;
      }
      // With focus on a button or link, Enter presses that instead.
      if (e.key === "Enter" && !e.shiftKey && now.selected && !target?.closest("button, a, summary")) {
        e.preventDefault();
        now.onChoose(now.selected);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  return (
    <div className={`${SCREEN} ${ready ? "" : "invisible"}`}>
      <Title eyebrow={current ? "Change your starting point" : "Getting started"} focus={focus} id={headingId}>
        Where are you starting from?
      </Title>
      <p className="mt-3 text-sub">
        {current
          ? "Pick the one that fits you now. Your lessons, stars and results all stay."
          : "Pick the one that sounds most like you. You can change it later."}
      </p>

      <ol aria-labelledby={headingId} className="mt-8 flex flex-col gap-3">
        {CHOICES.map((choice) => {
          const on = selected === choice.profile;
          return (
            <li key={choice.profile}>
              <button
                type="button"
                ref={(el) => {
                  buttons.current[choice.profile] = el;
                }}
                aria-keyshortcuts={choice.key}
                aria-current={current === choice.profile ? "true" : undefined}
                onClick={() => onChoose(choice.profile)}
                onFocus={() => setSelected(choice.profile)}
                className={`group flex w-full items-start gap-4 rounded-theme border bg-surface p-5 text-left transition-colors hover:bg-surface-2 motion-reduce:transition-none ${
                  on ? "border-main" : "border-transparent"
                }`}
              >
                <span aria-hidden className="mt-0.5 shrink-0 text-base">
                  <Kbd>{choice.key}</Kbd>
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block text-lg font-medium leading-snug text-text">{choice.title}</span>
                  <span className="mt-1 block text-sub">{choice.line}</span>
                  {current === choice.profile && <span className="mt-2 block text-sm font-medium text-main">Your choice now</span>}
                </span>
                <ArrowRight
                  aria-hidden
                  className={`mt-1 size-5 shrink-0 group-hover:text-main ${on ? "text-main" : "text-sub"}`}
                />
              </button>
            </li>
          );
        })}
      </ol>

      <p className="mt-5 text-sm text-sub pointer-coarse:hidden">
        Press <Kbd>1</Kbd>, <Kbd>2</Kbd> or <Kbd>3</Kbd> to choose, then <Kbd>Enter</Kbd>.
      </p>

      {current === null && (
        <p className="mt-5 text-sm text-sub">
          Been here before?{" "}
          <Link href={DATA_SETTINGS} className={TEXT_LINK}>
            Bring your progress back
          </Link>
          .
        </p>
      )}

      {onKeep && (
        <div className="mt-6">
          <Button variant="ghost" onClick={onKeep}>
            Keep my choice
          </Button>
        </div>
      )}
    </div>
  );
}

/** The button that begins: a link to the start place, which Enter also follows. */
function Go({ place }: { place: StartPlace }) {
  const router = useRouter();
  const href = startHref(place);
  const unit = place.unitId ? unitMeta(place.unitId) : undefined;
  useEnter(() => router.push(href));

  return (
    <div>
      <ButtonLink href={href} variant="primary" size="lg" aria-keyshortcuts="Enter">
        {describeStart(place).action}
        <span aria-hidden className="pointer-coarse:hidden">
          <Kbd>Enter</Kbd>
        </span>
      </ButtonLink>
      {unit && (
        <p className="mt-3 text-sm text-sub">
          First up: <span className="text-text">{unit.title}</span>, about{" "}
          <span className="font-mono tabular-nums">{unit.minutes}</span> minutes.
        </p>
      )}
    </div>
  );
}

const FACTS: readonly { icon: LucideIcon; title: string; text: string }[] = [
  {
    icon: GraduationCap,
    title: "A course, step by step",
    text: "Short lessons teach where every key is and which finger presses it.",
  },
  { icon: Clock, title: "10 to 15 minutes a day", text: "A little every day works better than one long session." },
  { icon: LockOpen, title: "Nothing is locked", text: "Follow the path, or open any lesson you like." },
  {
    icon: HardDrive,
    title: "Saved in this browser",
    text: "Your progress stays on this device. You do not need an account.",
  },
];

/** Where a beginner starts. */
const FIRST = recommendStart("new", null, null);

/** What a beginner sees after answering: how the course works, and the way in. */
function Welcome({ focus, onChange }: { focus: boolean; onChange(): void }) {
  return (
    <div className={SCREEN}>
      <Title eyebrow="You are all set" focus={focus}>
        Welcome to Typid
      </Title>
      <PhoneCard path={startHref(FIRST)} className="mt-5" />
      <p className="mt-3 text-sub">Here is how it works.</p>

      <ul className="mt-8 grid gap-3 sm:grid-cols-2">
        {FACTS.map(({ icon: Icon, title, text }) => (
          <li key={title} className="flex gap-3 rounded-theme bg-surface p-4">
            <Icon aria-hidden className="mt-0.5 size-5 shrink-0 text-main" />
            <div className="min-w-0">
              <p className="font-medium text-text">{title}</p>
              <p className="mt-1 text-sm text-sub">{text}</p>
            </div>
          </li>
        ))}
      </ul>

      <div className="mt-8">
        <Go place={FIRST} />
      </div>
      <div className="mt-6">
        <Button variant="ghost" onClick={onChange}>
          Change my answer
        </Button>
      </div>
    </div>
  );
}

/** The two headline numbers of a placement test. */
function Numbers({ wpm, accuracy }: { wpm: number; accuracy: number | null }) {
  return (
    <div className="mt-8 flex flex-wrap items-end gap-x-12 gap-y-4">
      <Stat label="words per minute" value={wpm} accent size="lg" />
      {accuracy !== null && <Stat label="accuracy" value={`${Math.floor(accuracy)}%`} accent size="lg" />}
    </div>
  );
}

function TargetLine({ children }: { children: ReactNode }) {
  return (
    <p className="mt-3 text-sub">
      {children} You can change this target in{" "}
      <Link href="/settings/" className={TEXT_LINK}>
        Settings
      </Link>
      .
    </p>
  );
}

/** Under a result: the run second by second, and the ways to do it over. */
function After({ series, onRetake, onChange }: { series: RunSeries | null; onRetake(): void; onChange(): void }) {
  const chartId = useId();
  return (
    <>
      {series && (
        <section aria-labelledby={chartId} className="mt-12">
          <h2 id={chartId} className="mb-4 text-sm font-medium text-text">
            Your test, second by second
          </h2>
          <RunChart seconds={series} />
        </section>
      )}
      <div className="mt-8 flex flex-wrap items-center gap-2">
        <Button onClick={onRetake}>
          <RotateCcw aria-hidden className="size-4" />
          {series ? "Take the test again" : "Take the test"}
        </Button>
        <Button variant="ghost" onClick={onChange}>
          Change my answer
        </Button>
      </div>
    </>
  );
}

interface ResultProps {
  wpm: number | null;
  accuracy: number | null;
  series: RunSeries | null;
  /** The target speed now saved in settings. */
  target: number;
  focus: boolean;
  onRetake(): void;
  onChange(): void;
}

/** After a relearner's test: the baseline, and the honest note about what comes next. */
function RelearnerResult({ wpm, accuracy, series, target, focus, onRetake, onChange }: ResultProps) {
  return (
    <div className={SCREEN}>
      <Title eyebrow="Placement test" focus={focus}>
        {wpm !== null ? "Your baseline is saved" : "Ready to start again"}
      </Title>
      {wpm !== null && <Numbers wpm={wpm} accuracy={accuracy} />}

      <Card className="mt-8 p-6">
        <h2 className="text-lg font-semibold tracking-tight text-text">Expect to slow down first</h2>
        <p className="mt-2 text-sub">
          Learning the proper fingers makes you slower for a week or two. That is normal: your hands are learning new
          moves. After that, it makes you faster than you are today.
        </p>
        <p className="mt-3 text-sub">
          {wpm !== null ? (
            <>
              Your baseline of <Wpm value={wpm} /> is saved, so you can watch yourself pass it.
            </>
          ) : (
            "You skipped the test, so no new baseline was saved. You can take it whenever you like."
          )}
        </p>
        <TargetLine>
          Aim for <Wpm value={target} /> with the proper fingers first.
        </TargetLine>
        <div className="mt-6">
          <Go place={recommendStart("relearner", wpm, accuracy)} />
        </div>
      </Card>

      <After series={series} onRetake={onRetake} onChange={onChange} />
    </div>
  );
}

const PLACES: readonly { href: string; icon: LucideIcon; title: string; text: string }[] = [
  { href: "/trainer/", icon: Target, title: "Smart trainer", text: "Practice that works on your weakest keys." },
  { href: "/practice/", icon: Dumbbell, title: "Practice hub", text: "Drills for speed, accuracy and tricky words." },
  { href: "/", icon: Keyboard, title: "Tests", text: "Timed tests, quotes and your own text." },
];

/** After a touch typist's test: where to start, a target speed, and the other places to go. */
function ExperiencedResult({ wpm, accuracy, series, target, focus, onRetake, onChange }: ResultProps) {
  const place = recommendStart("experienced", wpm, accuracy);
  const copy = describeStart(place);
  const primary = startHref(place);

  return (
    <div className={SCREEN}>
      <Title eyebrow="Placement test" focus={focus}>
        Here is where to start
      </Title>
      {wpm !== null && <Numbers wpm={wpm} accuracy={accuracy} />}

      <Card className="mt-8 p-6">
        <p className="text-sm font-medium text-main">Our suggestion</p>
        <h2 className="mt-1 text-xl font-semibold tracking-tight text-text">{copy.title}</h2>
        <p className="mt-2 text-sub">
          {wpm !== null ? copy.why : "You skipped the test, so this is where the course starts people who already touch type."}
        </p>
        <TargetLine>
          Aim for <Wpm value={target} /> next.
        </TargetLine>
        <div className="mt-6">
          <Go place={place} />
        </div>
      </Card>

      <nav aria-label="Other places to practise" className="mt-3">
        <ul className="grid gap-3 sm:grid-cols-3">
          {PLACES.filter((p) => p.href !== primary).map(({ href, icon: Icon, title, text }) => (
            <li key={href}>
              <Link
                href={href}
                className="flex h-full gap-3 rounded-theme bg-surface p-4 transition-colors hover:bg-surface-2 motion-reduce:transition-none"
              >
                <Icon aria-hidden className="mt-0.5 size-5 shrink-0 text-main" />
                <span className="min-w-0">
                  <span className="block font-medium text-text">{title}</span>
                  <span className="mt-1 block text-sm text-sub">{text}</span>
                </span>
              </Link>
            </li>
          ))}
        </ul>
      </nav>

      <After series={series} onRetake={onRetake} onChange={onChange} />
    </div>
  );
}

/** For someone who has already answered: their choice, their baseline, and a way to change it. */
function Summary({
  profile,
  placementWpm,
  onboardedAt,
  target,
  focus,
  onChange,
}: {
  profile: Profile;
  placementWpm: number | null;
  onboardedAt: number | null;
  target: number;
  focus: boolean;
  onChange(): void;
}) {
  const course = useCourse();
  const next = course.nextUnit;
  const facts: { label: string; value: ReactNode; wide?: boolean }[] = [
    {
      label: "Baseline",
      value:
        placementWpm !== null ? (
          <>
            {Math.round(placementWpm)}
            <span className="ml-1.5 font-sans text-sm text-sub">wpm</span>
          </>
        ) : (
          <span className="font-sans text-base text-sub">Not measured</span>
        ),
    },
    {
      label: "Target speed",
      value: (
        <>
          {target}
          <span className="ml-1.5 font-sans text-sm text-sub">wpm</span>
        </>
      ),
    },
  ];
  if (onboardedAt !== null) {
    facts.push({
      label: "Chosen on",
      value: <span className="font-sans text-base">{DATE.format(new Date(onboardedAt))}</span>,
      wide: true,
    });
  }

  return (
    <div className={SCREEN}>
      <Title eyebrow="Getting started" focus={focus}>
        Your starting point
      </Title>
      <p className="mt-3 text-sub">This is what you told us. Changing it keeps all your progress.</p>

      <Card className="mt-8 p-6">
        <p className="text-sm text-sub">You said</p>
        <p className="mt-1 text-lg font-medium leading-snug text-text">{choiceFor(profile).title}</p>

        <dl className="m-0 mt-6 grid grid-cols-2 gap-x-8 gap-y-5 sm:grid-cols-3">
          {facts.map((fact) => (
            <div key={fact.label} className={fact.wide ? "col-span-2 sm:col-span-1" : undefined}>
              <dt className="text-sm text-sub">{fact.label}</dt>
              <dd className="m-0 font-mono text-xl tabular-nums text-text">{fact.value}</dd>
            </div>
          ))}
        </dl>
      </Card>

      <div className="mt-6 flex flex-wrap items-center gap-3">
        <ButtonLink href={next ? `/learn/${next.id}/` : "/practice/"} variant="primary">
          {next ? (course.started ? "Continue learning" : "Start learning") : "Go to practice"}
          <ArrowRight aria-hidden className="size-4" />
        </ButtonLink>
        <Button onClick={onChange}>Change</Button>
      </div>
    </div>
  );
}

/**
 * The first visit: one question about where the visitor is starting from,
 * then a welcome, or a short placement test and a recommendation. Someone who
 * has already answered sees their answer instead, and can change it.
 */
export function StartPage() {
  const loaded = useProgress((s) => s.hydrated);
  const profile = useProgress((s) => s.profile);
  const placementWpm = useProgress((s) => s.placementWpm);
  const onboardedAt = useProgress((s) => s.onboardedAt);
  const target = useSettings((s) => s.targetWpm);

  const [view, setView] = useState<View>({ kind: "auto" });
  /** Screens shown after the first. From the second on, a new screen takes focus. */
  const [steps, setSteps] = useState(0);
  const focus = steps > 0;
  useEffect(() => {
    if (steps > 0) window.scrollTo(0, 0);
  }, [steps]);

  const go = (next: View) => {
    setView(next);
    setSteps((n) => n + 1);
  };

  const choose = (chosen: Profile) => {
    const seconds = placementSeconds(chosen);
    if (chosen === "new" || seconds === null) {
      saveStart(chosen, null, Date.now());
      go({ kind: "welcome" });
    } else {
      go({ kind: "placement", profile: chosen, seconds, seed: newSeed() });
    }
  };

  const finish = (tested: Tested, seconds: PlacementSeconds, run: FinishedRun) => {
    const at = Date.now();
    const wpm = Math.round(run.stats.wpm);
    saveStart(tested, wpm, at);
    go({ kind: "result", profile: tested, wpm, accuracy: run.stats.accuracy, series: toSeries(run.stats.perSecond) });
    // The one place this run is recorded.
    completeRun({ kind: "test", mode: placementMode(seconds), run, info: { tier: "200", placement: true }, at }).catch(() =>
      toast("This result could not be saved on this device.", "error"),
    );
  };

  const skip = (tested: Tested) => {
    saveStart(tested, null, Date.now());
    go({ kind: "result", profile: tested, wpm: null, accuracy: null, series: null });
  };

  const ask = () => go({ kind: "question" });

  switch (view.kind) {
    case "welcome":
      return <Welcome focus={focus} onChange={ask} />;

    case "placement": {
      const { profile: tested, seconds, seed } = view;
      return (
        <div className={SCREEN}>
          <div className="dim-while-typing">
            <Title eyebrow="Placement test" focus={false}>
              Type for {seconds} seconds
            </Title>
            <p className="mt-3 max-w-2xl text-sub">
              {tested === "relearner"
                ? "Type the words the way you type today. Look at the keys if you need to."
                : "Type the words the way you normally do."}{" "}
              Mistakes are fine: keep going. The clock starts with your first key.
            </p>
          </div>
          <div className="mt-10">
            <Placement
              key={seed}
              seconds={seconds}
              seed={seed}
              onFinish={(run) => finish(tested, seconds, run)}
              onBack={ask}
              onSkip={() => skip(tested)}
            />
          </div>
        </div>
      );
    }

    case "result": {
      const { profile: tested } = view;
      const seconds = placementSeconds(tested) ?? 30;
      const props: ResultProps = {
        wpm: view.wpm,
        accuracy: view.accuracy,
        series: view.series,
        target,
        focus,
        onRetake: () => go({ kind: "placement", profile: tested, seconds, seed: newSeed() }),
        onChange: ask,
      };
      return tested === "relearner" ? <RelearnerResult {...props} /> : <ExperiencedResult {...props} />;
    }

    case "question":
      return (
        <Question
          current={profile}
          ready={loaded}
          focus={focus}
          onChoose={choose}
          onKeep={profile ? () => go({ kind: "auto" }) : null}
        />
      );

    case "auto":
      if (loaded && profile) {
        return (
          <Summary
            profile={profile}
            placementWpm={placementWpm}
            onboardedAt={onboardedAt}
            target={target}
            focus={focus}
            onChange={ask}
          />
        );
      }
      // Until saved progress has loaded this is the prerendered page: the question, kept out of sight.
      return <Question current={null} ready={loaded} focus={focus} onChoose={choose} onKeep={null} />;
  }
}
