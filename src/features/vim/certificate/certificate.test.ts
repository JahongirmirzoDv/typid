import { describe, expect, it } from "vitest";
import { CERT_DISCLAIMER } from "@/features/motivation/certificate";
import { paperLook, vimCertificateFile, vimCertificateText } from "./certificate";

// 28 December 2026, noon, in the zone of the device.
const NOW = new Date(2026, 11, 28, 12).getTime();

describe("vimCertificateText", () => {
  it("says which course it is and how big, and that the exam was passed", () => {
    expect(vimCertificateText("  Ada   Vale ", NOW)).toEqual({
      heading: "Certificate of practice",
      name: "Ada Vale",
      completed: "has passed the final exam of the",
      milestone: "Typid Vim course: 89 units, 135 commands",
      result: null,
      issued: "Issued 28 December 2026",
      disclaimer: CERT_DISCLAIMER,
    });
  });

  it("says nothing about speed, and names nobody else as its giver", () => {
    const all = Object.values(vimCertificateText("Ada", NOW)).join(" ");
    expect(all).not.toMatch(/WPM|words per minute|speed|accuracy|accredit|official|certified by/i);
  });

  it("has a name when none was typed", () => {
    expect(vimCertificateText(" ", NOW).name).toBe("A Typid learner");
  });
});

describe("vimCertificateFile", () => {
  it("is made of small letters, digits and hyphens", () => {
    expect(vimCertificateFile("Ada Vale")).toBe("typid-vim-certificate-ada-vale.png");
    expect(vimCertificateFile("Zoë  O'Neil")).toBe("typid-vim-certificate-zo-o-neil.png");
    expect(vimCertificateFile("")).toBe("typid-vim-certificate.png");
  });
});

describe("paperLook", () => {
  it("is dark ink on white in the same fonts, so that a dark theme does not empty the printer", () => {
    const look = { bg: "#000", line: "#111", text: "#eee", sub: "#aaa", main: "#fa0", onMain: "#000", sans: "Lexend", mono: "Fira" };
    expect(paperLook(look)).toMatchObject({ bg: "#ffffff", sans: "Lexend", mono: "Fira" });
    expect(paperLook(look).text).not.toBe("#eee");
  });
});
