"use client";

import { Check, Circle, Download } from "lucide-react";
import { useEffect, useId, useMemo, useRef, useState } from "react";
import { db } from "@/store/db";
import { useProgress, type Progress } from "@/store/progress";
import { useSettings } from "@/store/settings";
import { Button, ButtonLink, EmptyState, PageHeader, Segmented, toast } from "@/ui";
import {
  CERT_DISCLAIMER,
  CERT_MIN_ACCURACY,
  CERT_TEST_MIN_MINUTES,
  certificateFileName,
  certificateLevels,
  certificateTests,
  certificateText,
  longTestNote,
  type CertificateFacts,
  type CertificateId,
  type CertificateLevel,
} from "./certificate";
import { CERT_HEIGHT, CERT_WIDTH, certificateFonts, drawCertificate, readLook } from "./certificateCanvas";
import { loadCourse } from "./courseData";

const NAME_MAX = 60;

const NOTHING_YET: CertificateFacts = { coreComplete: false, courseComplete: false, finalExamPassed: false, tests: [] };

/** Gathers what the certificates depend on: the learner's place in the course and their saved long tests. */
async function gatherFacts(units: Progress["units"]): Promise<CertificateFacts> {
  const course = await loadCourse();
  let tests: CertificateFacts["tests"] = [];
  try {
    // Shorter runs can never count, so they are left in the database.
    const rows = await db()
      .results.filter((r) => r.durationMs >= 100_000 && (r.kind === "test" || r.kind === "lesson"))
      .toArray();
    tests = certificateTests(rows, course.checkpointIds);
  } catch {
    // Without the saved tests the course certificates can still be offered.
  }
  const { coreComplete, courseComplete, finalExamPassed } = course.facts(units);
  return { coreComplete, courseComplete, finalExamPassed, tests };
}

/** The certificate the page opens on: the course milestone if there is one, else the fastest speed. */
function defaultLevel(earned: readonly CertificateLevel[]): CertificateLevel | undefined {
  return earned.find((l) => l.id === "exam") ?? earned.find((l) => l.id === "core") ?? earned.at(-1);
}

function Preview({ level, name }: { level: CertificateLevel; name: string }) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  // Redraw when the look of the site changes, so the picture always matches the theme.
  const theme = useSettings((s) => s.theme);
  const customTheme = useSettings((s) => s.customTheme);
  const font = useSettings((s) => s.font);
  const text = useMemo(() => certificateText(level, name, 0), [level, name]);

  useEffect(() => {
    let live = true;
    const draw = () => {
      const ctx = canvasRef.current?.getContext("2d");
      if (!live || !ctx) return;
      drawCertificate(ctx, certificateText(level, name, Date.now()), readLook());
    };
    draw();
    // The first pass may have used stand-in fonts: draw again once the real ones are in.
    const fonts = document.fonts;
    if (fonts) {
      Promise.all(certificateFonts(readLook()).map((f) => fonts.load(f)))
        .then(draw)
        .catch(() => undefined);
    }
    return () => {
      live = false;
    };
  }, [level, name, theme, customTheme, font]);

  const download = () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    canvas.toBlob((blob) => {
      if (!blob) {
        toast("The picture could not be made. Please try again.", "error");
        return;
      }
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = certificateFileName(name, level.id);
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.setTimeout(() => URL.revokeObjectURL(url), 10_000);
    }, "image/png");
  };

  return (
    <div>
      <canvas
        ref={canvasRef}
        width={CERT_WIDTH}
        height={CERT_HEIGHT}
        role="img"
        aria-label={`Certificate preview. ${text.heading}. ${text.name} ${text.completed} ${text.milestone}. ${
          text.result ? `${text.result}. ` : ""
        }${text.disclaimer}`}
        className="h-auto w-full max-w-3xl rounded-theme border border-line"
      />
      <div className="mt-4 flex flex-wrap items-center gap-x-4 gap-y-2">
        <Button variant="primary" onClick={download}>
          <Download aria-hidden size={16} />
          Download as a picture
        </Button>
        <p className="text-sm text-sub">
          A PNG file you can print or share. It uses the colours of your theme, so pick a light theme before you print.
        </p>
      </div>
    </div>
  );
}

/** Explains the certificates, shows which are earned, and makes the picture for an earned one. */
export function CertificatePage() {
  const ready = useProgress((s) => s.hydrated);
  const units = useProgress((s) => s.units);
  const name = useProgress((s) => s.certificateName);
  const nameId = useId();

  const [facts, setFacts] = useState<CertificateFacts | null>(null);
  useEffect(() => {
    if (!ready) return;
    let live = true;
    void gatherFacts(units).then((f) => {
      if (live) setFacts(f);
    });
    return () => {
      live = false;
    };
  }, [ready, units]);

  const levels = useMemo(() => certificateLevels(facts ?? NOTHING_YET), [facts]);
  const earned = levels.filter((l) => l.earned);
  const [picked, setPicked] = useState<CertificateId | null>(null);
  const level = earned.find((l) => l.id === picked) ?? defaultLevel(earned);

  // The test page opens on whatever was used last, so set it to a test long enough to count.
  const pickLongTest = () => useSettings.getState().setTest({ mode: "time", seconds: CERT_TEST_MIN_MINUTES * 60 });

  return (
    <div className="pb-16">
      <PageHeader
        title="Certificate"
        lead="A record of what you have learned, to print or share. You make it yourself, from your own results."
      />

      <section aria-labelledby="cert-levels" className="mb-12">
        <h2 id="cert-levels" className="text-lg font-semibold text-text">
          What you can earn
        </h2>
        <p className="mt-1 max-w-2xl text-sm text-sub">
          There are six certificates: two for the course and four for speed. Each one opens when you reach it.
        </p>
        <ul className="mt-4 divide-y divide-line rounded-theme border border-line">
          {levels.map((l) => (
            <li key={l.id} className="flex items-start gap-3 px-4 py-3">
              <span aria-hidden className={`mt-0.5 shrink-0 ${facts && l.earned ? "text-success" : "text-sub"}`}>
                {facts && l.earned ? <Check size={18} strokeWidth={2.5} /> : <Circle size={18} strokeWidth={1.75} />}
              </span>
              <div className="min-w-0 flex-1">
                <p className="font-medium text-text">{l.title}</p>
                <p className="text-sm text-sub">{l.requirement}</p>
              </div>
              {facts && (
                <span className={`shrink-0 text-sm ${l.earned ? "text-success" : "text-sub"}`}>
                  {l.earned ? "Earned" : "Not yet"}
                </span>
              )}
            </li>
          ))}
        </ul>

        {facts && (
          <div className="mt-4 flex flex-wrap items-center gap-x-4 gap-y-2 text-sm text-sub">
            <p className="max-w-2xl">{longTestNote(facts.tests)}</p>
            <ButtonLink href="/" size="sm" onClick={pickLongTest}>
              Take a {CERT_TEST_MIN_MINUTES}-minute test
            </ButtonLink>
          </div>
        )}
      </section>

      <section aria-labelledby="cert-make" className="mb-12">
        <h2 id="cert-make" className="text-lg font-semibold text-text">
          Your certificate
        </h2>
        {!facts ? (
          <p className="mt-2 text-sm text-sub" aria-live="polite">
            Looking at your results…
          </p>
        ) : !level ? (
          <div className="mt-4">
            <EmptyState title="No certificate yet">
              <p>
                Complete the core path of the course, or reach 30 WPM at {CERT_MIN_ACCURACY}% accuracy in a{" "}
                {CERT_TEST_MIN_MINUTES}-minute test, and your first one opens.
              </p>
              <div className="mt-4 flex flex-wrap justify-center gap-3">
                <ButtonLink href="/learn/" variant="primary">
                  Go to the course
                </ButtonLink>
              </div>
            </EmptyState>
          </div>
        ) : (
          <div className="mt-4 flex flex-col gap-6">
            <div className="flex flex-col gap-6 sm:flex-row sm:items-end">
              <div className="w-full max-w-sm">
                <label htmlFor={nameId} className="mb-1.5 block text-sm text-sub">
                  Name on the certificate
                </label>
                <input
                  id={nameId}
                  type="text"
                  value={name}
                  maxLength={NAME_MAX}
                  autoComplete="name"
                  spellCheck={false}
                  placeholder="Type your name"
                  onChange={(e) =>
                    useProgress.getState().patch({ certificateName: e.target.value.slice(0, NAME_MAX) })
                  }
                  className="w-full rounded-theme border border-line bg-surface px-3 py-2 text-text placeholder:text-sub"
                />
              </div>
              {earned.length > 1 && (
                <div>
                  <p className="mb-1.5 text-sm text-sub">Which one</p>
                  <Segmented<CertificateId>
                    label="Which certificate"
                    value={level.id}
                    options={earned.map((l) => ({ value: l.id, label: l.title }))}
                    onChange={setPicked}
                  />
                </div>
              )}
            </div>
            <Preview level={level} name={name} />
          </div>
        )}
      </section>

      <section aria-labelledby="cert-honest" className="max-w-2xl">
        <h2 id="cert-honest" className="text-lg font-semibold text-text">
          What it does and does not prove
        </h2>
        <p className="mt-2 text-sm text-sub">
          Typid has no accounts and never sends your results anywhere, so nobody can check who did the typing. That is
          why every certificate carries this line:
        </p>
        <p className="mt-3 border-l-2 border-main pl-4 text-sm text-text">{CERT_DISCLAIMER}</p>
        <p className="mt-3 text-sm text-sub">
          Your name is saved only in this browser, so it is there the next time you come back.
        </p>
      </section>
    </div>
  );
}
