import type { Metadata } from "next";
import { VimCertificate } from "@/features/vim/certificate/VimCertificate";

export const metadata: Metadata = {
  title: "Vim certificate",
  description: "Pass the last exam of the free Typid Vim course and make your own certificate, to print or to keep as a picture. Self-issued and free.",
};

export default function Page() {
  return <VimCertificate />;
}
