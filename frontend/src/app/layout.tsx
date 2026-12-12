import type { Metadata } from "next";
import { Archivo, Inter, JetBrains_Mono } from "next/font/google";
import { AppRouterCacheProvider } from "@mui/material-nextjs/v15-appRouter";
import { ThemeProvider } from "@/components/providers/ThemeProvider";
import { QueryProvider } from "@/components/providers/QueryProvider";
import "./globals.css";

const archivo = Archivo({ subsets: ["latin"], variable: "--font-archivo", display: "swap" });
const inter = Inter({ subsets: ["latin"], variable: "--font-inter", display: "swap" });
const jetbrainsMono = JetBrains_Mono({ subsets: ["latin"], variable: "--font-code", display: "swap" });

export const metadata: Metadata = {
  metadataBase: new URL("https://pager-chat.vercel.app"),
  title: { default: "Pager | Guest Chat and Collaborative Code Space", template: "%s | Pager" },
  description: "Chat as a guest, share room codes and files, and collaborate in Code Space from your browser.",
  applicationName: "Pager",
  keywords: ["Pager chat", "guest chat", "chat room with code", "shared code space", "collaborative code editor", "share files in chat"],
  authors: [{ name: "Pager" }],
  icons: {
    icon: [
      { url: "/branding/pager-favicon.svg", type: "image/svg+xml" },
      { url: "/branding/pager-favicon-16.png", sizes: "16x16", type: "image/png" },
      { url: "/branding/pager-favicon-32.png", sizes: "32x32", type: "image/png" },
      { url: "/branding/pager-favicon-48.png", sizes: "48x48", type: "image/png" },
    ],
    apple: [{ url: "/apple-icon.png", sizes: "1024x1024", type: "image/png" }],
  },
  manifest: "/manifest.webmanifest",
  openGraph: {
    type: "website",
    siteName: "Pager",
    url: "/",
    title: "Pager | Guest Chat and Collaborative Code Space",
    description: "Guest rooms, file messages, and collaborative Code Space in your browser.",
  },
  twitter: { card: "summary_large_image", title: "Pager | Guest Chat and Collaborative Code Space" },
  robots: { index: true, follow: true, googleBot: { index: true, follow: true } },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" suppressHydrationWarning>
      <body className={`${archivo.variable} ${inter.variable} ${jetbrainsMono.variable}`} suppressHydrationWarning>
        <AppRouterCacheProvider options={{ enableCssLayer: true }}>
          <ThemeProvider>
            <QueryProvider>{children}</QueryProvider>
          </ThemeProvider>
        </AppRouterCacheProvider>
      </body>
    </html>
  );
}
