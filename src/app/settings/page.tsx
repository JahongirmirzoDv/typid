import type { Metadata } from "next";
import { SettingsPage } from "@/features/settings/SettingsPage";

export const metadata: Metadata = {
  title: "Settings",
  description:
    "Make Typid yours: themes and your own colours, typing fonts, key sounds, what happens on a mistake, your keyboard layout, daily goals, and backups of your progress.",
};

export default function Page() {
  return <SettingsPage />;
}
