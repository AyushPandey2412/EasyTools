import { ImageResponse } from "next/og";

export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

export default function OpenGraphImage() {
  return new ImageResponse(
    <div style={{ width: "100%", height: "100%", display: "flex", flexDirection: "column", justifyContent: "center", padding: 85, background: "#0b141a", color: "#e9edef", fontFamily: "sans-serif" }}>
      <div style={{ fontSize: 46, fontWeight: 800, color: "#00a884", marginBottom: 45 }}>Pager.</div>
      <div style={{ fontSize: 82, lineHeight: 1.05, fontWeight: 800, letterSpacing: -3, maxWidth: 940 }}>Conversations and code in one place.</div>
      <div style={{ fontSize: 28, color: "#aac0c6", marginTop: 36 }}>Guest chat · Shared rooms · Code Space</div>
    </div>,
    size,
  );
}
