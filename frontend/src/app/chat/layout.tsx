import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Chat",
  description: "Open Pager to chat as a guest, join a room, and share files.",
  robots: { index: false, follow: false },
};

export default function ChatLayout({ children }: { children: React.ReactNode }) {
  return <>{children}</>;
}
