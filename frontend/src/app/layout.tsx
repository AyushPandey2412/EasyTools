import type { Metadata } from "next";
import { AppRouterCacheProvider } from "@mui/material-nextjs/v15-appRouter";
import { ThemeProvider } from "@/components/providers/ThemeProvider";
import { QueryProvider } from "@/components/providers/QueryProvider";
import "./globals.css";

export const metadata: Metadata = {
  metadataBase: new URL("https://pager-chat.vercel.app"),
  title: { default: "Pager | Guest Chat and Collaborative Code Space", template: "%s | Pager" },
  description: "Chat as a guest, share room codes and files, and collaborate in Code Space from your browser.",
  applicationName: "Pager",
  openGraph: {
    type: "website",
    siteName: "Pager",
    url: "/",
    title: "Pager | Guest Chat and Collaborative Code Space",
    description: "Guest rooms, file messages, and collaborative Code Space in your browser.",
  },
  twitter: { card: "summary_large_image", title: "Pager | Guest Chat and Collaborative Code Space" },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" suppressHydrationWarning>
      <body suppressHydrationWarning>
        <AppRouterCacheProvider options={{ enableCssLayer: true }}>
          <ThemeProvider>
            <QueryProvider>{children}</QueryProvider>
          </ThemeProvider>
        </AppRouterCacheProvider>
      </body>
    </html>
  );
}
