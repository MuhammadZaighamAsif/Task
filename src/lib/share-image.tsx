import { ImageResponse } from "next/og";
import { siteConfig } from "@/config/site";

/** Open Graph / Twitter card size (1.91:1), the ratio every major network crops to. */
export const SHARE_IMAGE_SIZE = { width: 1200, height: 630 } as const;

export const SHARE_IMAGE_ALT = `${siteConfig.name}: ${siteConfig.tagline}`;

const INDIGO = "#4f46e5";

function Mark({ size }: { size: number }) {
  return (
    <div
      style={{
        width: size,
        height: size,
        borderRadius: size * 0.25,
        background: INDIGO,
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
      }}
    >
      <svg width={size * 0.78} height={size * 0.78} viewBox="0 0 24 24" fill="none" stroke="#fff" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
        <rect x="3.5" y="3.5" width="17" height="17" rx="3.5" />
        <path d="M10 3.5v17M3.5 10H20.5" strokeWidth="1.8" />
        <path d="M15.25 12.25l.95 2.55 2.55.95-2.55.95-.95 2.55-.95-2.55-2.55-.95 2.55-.95z" fill="#fff" stroke="none" />
      </svg>
    </div>
  );
}

/** The small illustrative answer card on the right: same story as the landing page demo. */
function AnswerCard() {
  return (
    <div
      style={{
        display: "flex",
        flexDirection: "column",
        width: 380,
        padding: 28,
        borderRadius: 24,
        background: "#18181b",
        border: "1px solid #3f3f46",
        boxShadow: "0 30px 80px rgba(79,70,229,0.35)",
      }}
    >
      <div
        style={{
          display: "flex",
          alignSelf: "flex-end",
          padding: "12px 18px",
          borderRadius: 18,
          background: INDIGO,
          color: "#fff",
          fontSize: 22,
        }}
      >
        How much is still unpaid?
      </div>
      <div
        style={{
          display: "flex",
          flexDirection: "column",
          marginTop: 18,
          padding: "18px 20px",
          borderRadius: 18,
          background: "#09090b",
          border: "1px solid #3f3f46",
        }}
      >
        <div style={{ fontSize: 54, fontWeight: 700, color: "#fafafa", letterSpacing: -1 }}>$2,314.25</div>
        <div style={{ marginTop: 6, fontSize: 18, color: "#a1a1aa" }}>Sum of Amount where Status is Unpaid</div>
      </div>
      <div style={{ display: "flex", marginTop: 18, gap: 10 }}>
        <div style={{ display: "flex", flex: 1, justifyContent: "center", padding: "10px 0", borderRadius: 12, background: INDIGO, color: "#fff", fontSize: 20 }}>
          Confirm
        </div>
        <div style={{ display: "flex", flex: 1, justifyContent: "center", padding: "10px 0", borderRadius: 12, border: "1px solid #3f3f46", color: "#e4e4e7", fontSize: 20 }}>
          Undo
        </div>
      </div>
    </div>
  );
}

/** One branded card. Pass a `title` and `subtitle` for page-specific cards; the default is the home page. */
export function renderShareImage(title: string = siteConfig.tagline, subtitle: string = siteConfig.audience): ImageResponse {
  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          flexDirection: "column",
          justifyContent: "space-between",
          padding: "56px 64px",
          background: "linear-gradient(135deg, #09090b 0%, #18163a 100%)",
          color: "#fafafa",
        }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: 16 }}>
          <Mark size={52} />
          <div style={{ fontSize: 34, fontWeight: 700, letterSpacing: -0.5 }}>{siteConfig.name}</div>
        </div>

        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 48 }}>
          <div style={{ display: "flex", flexDirection: "column", flex: 1 }}>
            <div style={{ fontSize: title.length > 60 ? 54 : 64, fontWeight: 700, lineHeight: 1.1, letterSpacing: -1.5 }}>{title}</div>
            <div style={{ marginTop: 22, fontSize: 28, color: "#a1a1aa" }}>{`For ${subtitle}`}</div>
          </div>
          <AnswerCard />
        </div>

        <div style={{ display: "flex", gap: 28, fontSize: 22, color: "#a1a1aa" }}>
          <span>Preview before every change</span>
          <span>One-click undo</span>
          <span>Numbers computed by code</span>
        </div>
      </div>
    ),
    SHARE_IMAGE_SIZE,
  );
}
