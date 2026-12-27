import { ImageResponse } from "next/og";
import { LANGUAGES } from "@/i18n/config";
import { translator, type PlainMessage } from "@/i18n/translate";

const SIZE = { width: 1200, height: 630 };

/** The three things a delivery starts, drawn like on the start page: ink is past, colour is left, a ring is an estimate. */
const LINES: { label: PlainMessage; color: string; from: number; to: number; open?: boolean }[] = [
  { label: "Send it back", color: "#1f6b4f", from: 24, to: 74 },
  { label: "Get your money", color: "#3558a8", from: 50, to: 66 },
  { label: "If it breaks", color: "#1f6b4f", from: 24, to: 100, open: true },
];
const TODAY = 50;

export const dynamicParams = false;
export const generateStaticParams = () => Object.keys(LANGUAGES).map((language) => ({ language }));

const bar = (from: number, to: number, background: string) =>
  ({ position: "absolute", left: `${from}%`, width: `${to - from}%`, top: 20, height: 8, background }) as const;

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
      <div style={{ display: "flex", flexDirection: "column" }}>
        {LINES.map(({ label, color, from, to, open }) => (
          <div key={label} style={{ display: "flex", alignItems: "center", height: 48, fontSize: 28 }}>
            <div style={{ display: "flex", width: 270 }}>{t(label)}</div>
            <div style={{ display: "flex", position: "relative", flex: 1, height: 48 }}>
              <div style={bar(from, TODAY, "#16233b")} />
              <div style={bar(TODAY, to, color)} />
              {!open && (
                <div
                  style={{
                    position: "absolute",
                    left: `${to}%`,
                    top: 11,
                    width: 26,
                    height: 26,
                    marginLeft: -13,
                    borderRadius: 13,
                    border: `6px solid ${color}`,
                    background: "#f5f6f4",
                  }}
                />
              )}
              <div
                style={{ position: "absolute", left: `${TODAY}%`, top: 0, width: 4, height: 48, background: "#16233b" }}
              />
            </div>
          </div>
        ))}
      </div>
    </div>,
    SIZE,
  );
}
