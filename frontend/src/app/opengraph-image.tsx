import { ImageResponse } from "next/og";

export const alt = "Querio — Learn SQL and practice interview questions";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

export default function OpenGraphImage() {
  return new ImageResponse(
    <div style={{
      width: "100%",
      height: "100%",
      display: "flex",
      flexDirection: "column",
      justifyContent: "space-between",
      padding: "72px 82px",
      color: "#29251f",
      background: "linear-gradient(135deg, #fff8ec 0%, #f7eddb 100%)",
      fontFamily: "Arial, sans-serif",
    }}>
      <div style={{ display: "flex", alignItems: "center", gap: 18, fontSize: 34, fontWeight: 700 }}>
        <div style={{ width: 56, height: 56, display: "flex", alignItems: "center", justifyContent: "center", borderRadius: 16, color: "white", background: "#ce3563", fontFamily: "Georgia, serif", fontSize: 39 }}>q</div>
        querio
      </div>
      <div style={{ display: "flex", flexDirection: "column", gap: 18 }}>
        <div style={{ color: "#bd315a", fontSize: 22, fontWeight: 700, letterSpacing: 3 }}>LEARN SQL BY DOING</div>
        <div style={{ maxWidth: 900, fontSize: 68, lineHeight: 1.08, fontWeight: 700 }}>Practice SQL for your next interview.</div>
        <div style={{ color: "#706b60", fontSize: 29 }}>Guided lessons · Realistic questions · Free browser workspace</div>
      </div>
      <div style={{ display: "flex", alignItems: "center", gap: 18, color: "#756f63", fontSize: 24 }}>
        <span style={{ color: "#bd315a" }}>SELECT</span><span>curiosity</span><span style={{ color: "#bd315a" }}>FROM</span><span>practice</span>
      </div>
    </div>,
    { ...size },
  );
}
