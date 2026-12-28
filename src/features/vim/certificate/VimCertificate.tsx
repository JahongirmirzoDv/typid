"use client";

import { ArrowRight, Download, Printer } from "lucide-react";
import { useEffect, useId, useRef } from "react";
import { CERT_HEIGHT, CERT_WIDTH, certificateFonts, drawCertificate, readLook } from "@/features/motivation/certificateCanvas";
import { useProgress } from "@/store/progress";
import { useSettings } from "@/store/settings";
import { Button, ButtonLink, EmptyState, PageHeader, toast } from "@/ui";
import { useVimProgress } from "../useVim";
import { paperLook, vimCertificateFile, vimCertificateText } from "./certificate";

const NAME_MAX = 60;

/** One landscape page with nothing on it but the certificate. */
const PRINT_CSS = `
@media print {
  @page { size: landscape; margin: 0; }
  html, body { background: #fff !important; }
  #main { max-width: none !important; padding: 0 !important; }
  .vim-certificate canvas { display: block; width: auto !important; max-width: 100vw !important; height: auto !important; max-height: 98vh; margin: 0 auto; border: 0 !important; border-radius: 0 !important; }
}
`;

/** The certificate of the Vim course, once its exam is passed. */
export function VimCertificate() {
  const { ready, examPassed, completed, total } = useVimProgress();
  return (
    <div className="vim-certificate pb-16 print:pb-0">
      <style>{PRINT_CSS}</style>
      <div className="no-print">
        <PageHeader title="Vim certificate" lead="For passing the last exam of the Vim course. Print it, or keep it as a picture." />
      </div>
      {/* Until the saved progress is read, nothing is said about it. */}
      <div className="min-h-44">{!ready ? null : examPassed ? <Certificate /> : <NotYet done={completed.size} total={total} />}</div>
      <section aria-labelledby="vim-cert-honest" className="no-print mt-12 max-w-2xl">
        <h2 id="vim-cert-honest" className="font-semibold text-text">
          What it says and what it does not
        </h2>
        <p className="mt-2 text-sub">
          It says that you passed the exam on this site. Typid has no accounts and nobody watched you, so it is not a proof for a school or a job. The best proof is to sit down and show it.
        </p>
      </section>
    </div>
  );
}

function NotYet({ done, total }: { done: number; total: number }) {
  return (
    <EmptyState title="It opens when you pass the Vim exam">
      <p>
        The exam is the last unit of the course: twelve edits, without help.
        {done > 0 && ` You have learned ${done} of ${total} units so far.`}
      </p>
      <div className="mt-4 flex flex-wrap justify-center gap-3">
        <ButtonLink href="/vim/" variant="primary">
          Go to the course
          <ArrowRight aria-hidden className="size-4" />
        </ButtonLink>
        <ButtonLink href="/vim/vim-exam/">See the exam</ButtonLink>
      </div>
    </EmptyState>
  );
}

function Certificate() {
  const canvas = useRef<HTMLCanvasElement>(null);
  const nameId = useId();
  const name = useProgress((s) => s.certificateName);
  const theme = useSettings((s) => s.theme);
  const customTheme = useSettings((s) => s.customTheme);
  const font = useSettings((s) => s.font);
  const said = vimCertificateText(name, 0);

  useEffect(() => {
    let live = true;
    const draw = (onPaper = false) => {
      const ctx = canvas.current?.getContext("2d");
      if (!live || !ctx) return;
      const look = readLook();
      drawCertificate(ctx, vimCertificateText(name, Date.now()), onPaper ? paperLook(look) : look);
    };
    draw();
    // The first pass may have used stand-in fonts.
    if (document.fonts) {
      Promise.all(certificateFonts(readLook()).map((f) => document.fonts.load(f)))
        .then(() => draw())
        .catch(() => undefined);
    }
    // Also for somebody who prints with the browser's own menu.
    const before = () => draw(true);
    const after = () => draw();
    window.addEventListener("beforeprint", before);
    window.addEventListener("afterprint", after);
    return () => {
      live = false;
      window.removeEventListener("beforeprint", before);
      window.removeEventListener("afterprint", after);
    };
  }, [name, theme, customTheme, font]);

  const download = () => {
    canvas.current?.toBlob((blob) => {
      if (!blob) {
        toast("The picture could not be made. Please try again.", "error");
        return;
      }
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = vimCertificateFile(name);
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.setTimeout(() => URL.revokeObjectURL(url), 10_000);
    }, "image/png");
  };

  return (
    <div className="flex flex-col gap-6">
      <div className="no-print flex flex-wrap items-end justify-between gap-4">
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
            aria-describedby={`${nameId}-kept`}
            onChange={(e) => useProgress.getState().patch({ certificateName: e.target.value.slice(0, NAME_MAX) })}
            className="w-full rounded-theme border border-line bg-surface px-3 py-2 text-text placeholder:text-sub"
          />
        </div>
        <div className="flex flex-wrap gap-3">
          <Button variant="primary" onClick={() => window.print()}>
            <Printer aria-hidden className="size-4" />
            Print
          </Button>
          <Button onClick={download}>
            <Download aria-hidden className="size-4" />
            Download as a picture
          </Button>
        </div>
      </div>
      <p id={`${nameId}-kept`} className="no-print -mt-3 text-sm text-sub">
        Your name is kept with your progress in this browser. It prints in dark ink on white, whatever your theme is.
      </p>
      <canvas
        ref={canvas}
        width={CERT_WIDTH}
        height={CERT_HEIGHT}
        role="img"
        aria-label={`Certificate. ${said.name} ${said.completed} ${said.milestone}. ${said.disclaimer}`}
        className="h-auto w-full max-w-4xl rounded-theme border border-line"
      />
    </div>
  );
}
