import { ImageResponse } from "next/og";

export const alt = "OWNLY AI: everything you buy, finally organized";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

const stages: [string, string, number][] = [
  ["Ordered", "#16233b", 1],
  ["Delivered", "#16233b", 1],
  ["Return window", "#9a5200", 0.85],
  ["Warranty", "#1f6b4f", 0.15],
];

export default function OpenGraphImage() {
  return new ImageResponse(
    <div
      style={{
        width: "100%",
        height: "100%",
        display: "flex",
        flexDirection: "column",
        justifyContent: "space-between",
        background: "#f5f6f4",
        color: "#16233b",
        padding: 80,
      }}
    >
      <div style={{ fontSize: 34, fontWeight: 600 }}>OWNLY AI</div>
      <div style={{ display: "flex", flexDirection: "column", fontSize: 88, lineHeight: 1.05, letterSpacing: -3 }}>
        <span>Everything you buy.</span>
        <span>Finally organized.</span>
      </div>
      <div style={{ display: "flex", gap: 14 }}>
        {stages.map(([label, color, share]) => (
          <div key={label} style={{ display: "flex", flexDirection: "column", flex: 1, gap: 14, fontSize: 26 }}>
            <div style={{ display: "flex", height: 14, borderRadius: 7, background: "#d5dad8" }}>
              <div style={{ width: `${share * 100}%`, borderRadius: 7, background: color }} />
            </div>
            {label}
          </div>
        ))}
      </div>
    </div>,
    size,
  );
}
