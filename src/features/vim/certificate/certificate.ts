/** The words on the Vim certificate, and how it looks on paper. Pure. */
import { themeById } from "@/content/themes";
import { VIM_SKILLS } from "@/content/vim/skills";
import { VIM_UNITS } from "@/content/vim/units";
import { CERT_DISCLAIMER, certificateDate, cleanName, type CertificateText } from "@/features/motivation/certificate";
import type { CertificateLook } from "@/features/motivation/certificateCanvas";

/** Every line of it. `now` is the moment it is made. */
export function vimCertificateText(name: string, now: number): CertificateText {
  return {
    heading: "Certificate of practice",
    name: cleanName(name) || "A Typid learner",
    // The exam can be opened without the units before it, so this does not say that they were done.
    completed: "has passed the final exam of the",
    milestone: `Typid Vim course: ${VIM_UNITS.length} units, ${VIM_SKILLS.length} commands`,
    result: null,
    issued: `Issued ${certificateDate(now)}`,
    disclaimer: CERT_DISCLAIMER,
  };
}

export function vimCertificateFile(name: string): string {
  const slug = cleanName(name)
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
  return `typid-vim-certificate${slug ? `-${slug}` : ""}.png`;
}

/** The same fonts in the ink of the light theme, on white. */
export function paperLook(look: CertificateLook): CertificateLook {
  const { line, text, sub, main, onMain } = themeById("paper").colors;
  return { ...look, bg: "#ffffff", line, text, sub, main, onMain };
}
