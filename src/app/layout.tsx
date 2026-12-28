import type { Metadata, Viewport } from "next";
import { DEFAULT_THEME_ID, themeById } from "@/content/themes";
import { SITE_URL } from "@/features/guides/siteUrl";
import { BackupReminder } from "@/features/settings/BackupReminder";
import { BOOT_SCRIPT } from "@/features/settings/theme";
import { Footer } from "@/features/shell/Footer";
import { Header } from "@/features/shell/Header";
import { OfflineSupport } from "@/features/shell/Offline";
import { SyncMount } from "@/features/sync/SyncMount";
import { CleanStartMount } from "@/features/teacher/CleanStartMount";
import { PaletteMount } from "@/features/shell/PaletteMount";
import { StoreHydrator } from "@/features/shell/StoreHydrator";
import { Toaster } from "@/ui/toast";
import { fontVariables } from "./fonts";
import "./globals.css";

export const metadata: Metadata = {
  // A link preview needs the full address of its picture; this is the front of it.
  metadataBase: new URL(SITE_URL),
  title: { default: "Typid — learn to touch type, free", template: "%s · Typid" },
  description:
    "A free touch-typing school. Learn where every key is and which finger presses it, then practise until you are fast. No ads, no sign-up.",
  applicationName: "Typid",
  // What a chat or a social network shows when someone pastes a link to the site.
  // - No title or description here: Next copies each page's own into its preview, so a link to a
  //   guide shows the guide's name. Typed in here, the home page's would show for every page.
  // - No picture here: Next finds opengraph-image.png and its alt text beside this file, and uses
  //   the same picture for the Twitter card. scripts/make-brand-images.mjs draws it.
  // A page that sets `openGraph` of its own replaces all of this, picture included, so it must
  // repeat what it wants to keep.
  // The locale is British English: the site writes "colour" and "practise".
  openGraph: { type: "website", siteName: "Typid", locale: "en_GB" },
  twitter: { card: "summary_large_image" },
};

// No `themeColor` here: Next writes that tag again on every in-app navigation,
// which would put the default colour back over a learner's theme.
export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
};

/** The page background before a learner picks a theme. */
const DEFAULT_BG = themeById(DEFAULT_THEME_ID).colors.bg;

/**
 * Keeps the browser's own colour (a phone's address bar) the same as the page
 * background. Runs after the boot script, so the colour is right before anything
 * paints, then watches <html> so it follows a theme as soon as one is picked or
 * tried on.
 */
const THEME_COLOR_SCRIPT = `(function(){var r=document.documentElement,m=document.createElement("meta");function s(){var c=r.style.getPropertyValue("--bg").trim()||${JSON.stringify(
  DEFAULT_BG,
)};if(m.content!==c)m.content=c}m.name="theme-color";s();document.head.appendChild(m);new MutationObserver(s).observe(r,{attributes:true,attributeFilter:["style"]})})();`;

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    // The boot script sets theme variables on <html> before hydration.
    <html lang="en" className={`${fontVariables} h-full antialiased`} suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: BOOT_SCRIPT }} />
        <script dangerouslySetInnerHTML={{ __html: THEME_COLOR_SCRIPT }} />
        {/* With scripts off the page keeps the default theme, so name its colour here. */}
        <noscript>
          <meta name="theme-color" content={DEFAULT_BG} />
        </noscript>
      </head>
      <body className="flex min-h-full flex-col">
        <a
          href="#main"
          className="sr-only focus:not-sr-only focus:absolute focus:left-4 focus:top-4 focus:z-50 focus:rounded-md focus:bg-main focus:px-3 focus:py-2 focus:text-on-main"
        >
          Skip to content
        </a>
        <CleanStartMount />
        <StoreHydrator />
        <Header />
        <BackupReminder />
        <main id="main" className="mx-auto flex w-full max-w-6xl flex-1 flex-col px-4 sm:px-8">
          {children}
        </main>
        <Footer />
        <OfflineSupport />
        <SyncMount />
        <PaletteMount />
        <Toaster />
      </body>
    </html>
  );
}
