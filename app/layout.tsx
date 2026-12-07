import type { Metadata } from "next";
import { Inter, JetBrains_Mono } from "next/font/google";
import { Analytics } from "@vercel/analytics/next";
import { SpeedInsights } from "@vercel/speed-insights/next";
import { THEME_STORAGE_KEY } from "@/lib/theme";
import "./globals.css";
import AppMessageProvider from "./components/AppMessageProvider";

const inter = Inter({
  variable: "--font-sans",
  subsets: ["latin"],
  display: "swap",
});

const jetbrainsMono = JetBrains_Mono({
  variable: "--font-mono",
  subsets: ["latin"],
  display: "swap",
});

// Apply the saved preference before the first paint, including on full reloads.
const themeScript = `try {
  const theme = localStorage.getItem(${JSON.stringify(THEME_STORAGE_KEY)});
  document.documentElement.classList.toggle("dark", theme !== "light");
} catch {}`;

export const metadata: Metadata = {
  title: "Planforio | Tasks and Special Dates",
  description: "Organize your tasks, track due dates, and keep birthdays and anniversaries in one place.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="en"
      className={`${inter.variable} ${jetbrainsMono.variable} h-full antialiased dark`}
      suppressHydrationWarning
    >
      <head>
        <script dangerouslySetInnerHTML={{ __html: themeScript }} />
      </head>
      <body className="h-full font-sans antialiased bg-background text-foreground selection:bg-accent selection:text-accent-foreground">
        <AppMessageProvider>{children}</AppMessageProvider>
        <Analytics />
        <SpeedInsights />
      </body>
    </html>
  );
}
