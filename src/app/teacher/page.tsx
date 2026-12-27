import type { Metadata } from "next";
import { TeacherPage } from "@/features/teacher";

export const metadata: Metadata = {
  title: "For teachers",
  description:
    "Pick typing lessons for your class, share one link and collect the results. Free, with no accounts for you or your pupils.",
};

export default function Teacher() {
  return <TeacherPage />;
}
