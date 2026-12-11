import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Pager — Private Encrypted Chat & Code Space",
  description:
    "Pager is an encrypted messaging app with instant guest rooms, 1-on-1 direct chats, file sharing, and collaborative Code Space.",
  keywords: ["Pager", "encrypted chat", "private messaging", "code space", "real-time chat"],
  openGraph: {
    title: "Pager — Private Encrypted Chat & Code Space",
    description:
      "Fast encrypted messaging with instant guest rooms, 1-on-1 DMs, and collaborative Code Space.",
    type: "website",
  },
  twitter: {
    card: "summary_large_image",
    title: "Pager — Private Encrypted Chat & Code Space",
    description:
      "Fast encrypted messaging with instant guest rooms, 1-on-1 DMs, and collaborative Code Space.",
  },
};

export default function ChatLayout({ children }: { children: React.ReactNode }) {
  return <>{children}</>;
}
