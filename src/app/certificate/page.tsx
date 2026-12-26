import type { Metadata } from "next";
import { CertificatePage } from "@/features/motivation/CertificatePage";

export const metadata: Metadata = {
  title: "Certificate",
  description:
    "Make a certificate of your typing practice: for completing the Typid course, or for reaching 30, 40, 50 or 70 WPM at 96% accuracy in a 2-minute test. Self-issued and free.",
};

export default function Page() {
  return <CertificatePage />;
}
