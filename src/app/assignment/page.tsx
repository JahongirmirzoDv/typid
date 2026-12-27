import type { Metadata } from "next";
import { AssignmentPage } from "@/features/teacher";

export const metadata: Metadata = {
  title: "Your assignment",
  description:
    "The typing lessons your teacher picked for you, and how far you have got.",
};

export default function Assignment() {
  return <AssignmentPage />;
}
