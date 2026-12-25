import { StatusBarCover } from "@/components/status-bar-cover";
import { OpenTiming } from "@/components/open-timing";
import type { Metadata, Viewport } from "next";
import { Geist_Mono, Plus_Jakarta_Sans } from "next/font/google";
import { cookies } from "next/headers";
import { ConfirmHost } from "@/components/confirm-dialog";
import { InstallPrompt } from "@/components/install-prompt";
import { OutboxSync } from "@/components/outbox-sync";
import { ServiceWorkerRegister } from "@/components/sw-register";
import { BASE_HINT_COOKIE, isLightBase, parseTheme, resolveTheme, SYSTEM_THEME_SCRIPT, THEME_COOKIE, themeColor } from "@/lib/theme";
import { splashImages } from "@/lib/splash";
import "./globals.css";
import { NavDepthTracker } from "@/components/back-link";

// Ascent type (Aman, 25 Dec): Plus Jakarta Sans, a variable font.
const jakarta = Plus_Jakarta_Sans({
  variable: "--font-jakarta",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

/** The theme with "system" worked out from the last base this device used. */
async function currentTheme() {
  const jar = await cookies();
  return resolveTheme(parseTheme(jar.get(THEME_COOKIE)?.value), jar.get(BASE_HINT_COOKIE)?.value);
}

const baseMetadata: Metadata = {
  title: { default: "Repd", template: "%s · Repd" },
  description: "Log every set, warm-ups included, and see progression.",
  applicationName: "Repd",
  appleWebApp: {
    capable: true,
    title: "Repd",
    statusBarStyle: "black-translucent",
  },
  icons: {
    icon: [{ url: "/icons/icon-192.png", sizes: "192x192", type: "image/png" }],
    apple: [{ url: "/icons/apple-touch-icon.png", sizes: "180x180" }],
  },
  formatDetection: { telephone: false },
};

export async function generateMetadata(): Promise<Metadata> {
  const theme = await currentTheme();
  return {
    ...baseMetadata,
    appleWebApp: {
      capable: true,
      title: "Repd",
      // On a light base the iPhone status bar needs dark text.
      statusBarStyle: isLightBase(theme.base) ? "default" : "black-translucent",
      // Launch screen in this theme instead of a blank screen (lib/splash.ts).
      startupImage: splashImages(theme),
    },
  };
}

export async function generateViewport(): Promise<Viewport> {
  const { base } = await currentTheme();
  return {
    width: "device-width",
    initialScale: 1,
    viewportFit: "cover",
    themeColor: themeColor(base),
    colorScheme: isLightBase(base) ? "light" : "dark",
  };
}

export default async function RootLayout({ children }: LayoutProps<"/">) {
  const theme = await currentTheme();
  return (
    <html
      lang="en"
      data-base={theme.base}
      data-accent={theme.accent}
      // Theme colour before the stylesheet arrives, so a slow load never flashes white or black.
      style={{ backgroundColor: themeColor(theme.base) }}
      className={`${theme.base === "dark" ? "dark " : ""}${jakarta.variable} ${geistMono.variable} h-full antialiased`}
      // SYSTEM_THEME_SCRIPT may switch the base before React hydrates.
      suppressHydrationWarning
    >
      <head>
        <script dangerouslySetInnerHTML={{ __html: SYSTEM_THEME_SCRIPT }} />
      </head>
      <body className="min-h-full">
        {children}
        <StatusBarCover />
        <OpenTiming />
        <InstallPrompt />
        <ConfirmHost />
        <ServiceWorkerRegister />
        <NavDepthTracker />
        <OutboxSync />
      </body>
    </html>
  );
}
