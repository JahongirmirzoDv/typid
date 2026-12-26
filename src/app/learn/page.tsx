import type { Metadata } from "next";
import { CourseMap } from "@/features/learn/CourseMap";

export const metadata: Metadata = {
  title: "Learn to touch type",
  description:
    "The whole Typid course on one page: 12 stages and 81 short units that teach where every key is and which finger presses it. Free, and nothing is locked.",
};

export default function LearnPage() {
  return <CourseMap />;
}
