import type { Metadata, Viewport } from "next";
import { BOOT_SCRIPT } from "@/features/settings/theme";
import { Footer } from "@/features/shell/Footer";
import { Header } from "@/features/shell/Header";
import { OfflineSupport } from "@/features/shell/Offline";
import { PaletteMount } from "@/features/shell/PaletteMount";
import { StoreHydrator } from "@/features/shell/StoreHydrator";
import { Toaster } from "@/ui/toast";
import { fontVariables } from "./fonts";
import "./globals.css";

export const metadata: Metadata = {
  title: { default: "Typid — learn to touch type, free", template: "%s · Typid" },
  description:
    "A free touch-typing school. Learn where every key is and which finger presses it, then practise until you are fast. No ads, no sign-up.",
  applicationName: "Typid",
};

export const viewport: Viewport = {
  themeColor: "#22252a",
  width: "device-width",
  initialScale: 1,
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    // The boot script sets theme variables on <html> before hydration.
    <html lang="en" className={`${fontVariables} h-full antialiased`} suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: BOOT_SCRIPT }} />
      </head>
      <body className="flex min-h-full flex-col">
        <a
          href="#main"
          className="sr-only focus:not-sr-only focus:absolute focus:left-4 focus:top-4 focus:z-50 focus:rounded-md focus:bg-main focus:px-3 focus:py-2 focus:text-on-main"
        >
          Skip to content
        </a>
        <StoreHydrator />
        <Header />
        <main id="main" className="mx-auto flex w-full max-w-6xl flex-1 flex-col px-4 sm:px-8">
          {children}
        </main>
        <Footer />
        <OfflineSupport />
        <PaletteMount />
        <Toaster />
      </body>
    </html>
  );
}
