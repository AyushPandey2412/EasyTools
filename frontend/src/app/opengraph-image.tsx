import { ImageResponse } from "next/og";
import { readFileSync } from "node:fs";
import { join } from "node:path";

export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

export default function OpenGraphImage() {
  const logo = readFileSync(join(process.cwd(), "public", "branding", "pager-wordmark.svg")).toString("base64");
  return new ImageResponse(
    <div style={{ width: "100%", height: "100%", display: "flex", flexDirection: "column", justifyContent: "center", padding: 85, background: "#10191c", color: "#eaf5f1", fontFamily: "sans-serif" }}>
      <img src={`data:image/svg+xml;base64,${logo}`} width={195} height={70} alt="Pager" style={{ marginBottom: 45 }} />
      <div style={{ fontSize: 82, lineHeight: 1.05, fontWeight: 800, letterSpacing: -3, maxWidth: 940 }}>Talk it through. Work it out.</div>
      <div style={{ fontSize: 28, color: "#b4c2bf", marginTop: 36 }}>Guest chat / Shared rooms / Code Space</div>
    </div>,
    size,
  );
}
