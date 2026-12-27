import { ImageResponse } from "next/og";
import { LANGUAGES } from "@/i18n/config";
import { translator, type PlainMessage } from "@/i18n/translate";

const SIZE = { width: 1200, height: 630 };

const STAGES: [label: PlainMessage, color: string, share: number][] = [
  ["Ordered", "#16233b", 1],
  ["Delivered", "#16233b", 1],
  ["Return window", "#9a5200", 0.85],
  ["Warranty", "#1f6b4f", 0.15],
];

export const dynamicParams = false;
export const generateStaticParams = () => Object.keys(LANGUAGES).map((language) => ({ language }));

/** The picture that chats and social networks show next to a link. */
export async function GET(_: Request, { params }: RouteContext<"/share/[language]">) {
  const t = translator((await params).language === "en" ? "en" : "de");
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
        <span>{t("Your parcel is here.")}</span>
        <span>{t("We'll remember the rest.")}</span>
      </div>
      <div style={{ display: "flex", gap: 14 }}>
        {STAGES.map(([label, color, share]) => (
          <div key={label} style={{ display: "flex", flexDirection: "column", flex: 1, gap: 14, fontSize: 26 }}>
            <div style={{ display: "flex", height: 14, borderRadius: 7, background: "#d5dad8" }}>
              <div style={{ width: `${share * 100}%`, borderRadius: 7, background: color }} />
            </div>
            {t(label)}
          </div>
        ))}
      </div>
    </div>,
    SIZE,
  );
}
