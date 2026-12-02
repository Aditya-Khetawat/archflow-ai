import { ImageResponse } from "next/og"
import { NODE_COLORS } from "@/types/canvas"

export const alt = "ArchFlow AI: design system architecture by describing it"
export const size = { width: 1200, height: 630 }
export const contentType = "image/png"

const BG = "#0e100f"
const PAPER = "#eeeae1"
const WOOD = "#c9a774"
const LINE = "rgba(255,255,255,0.28)"

/** A small architecture diagram in the canvas's own palette. */
const NODES = [
  { label: "Web App", x: 0, y: 120, color: NODE_COLORS[1] },
  { label: "API Gateway", x: 230, y: 120, color: NODE_COLORS[7] },
  { label: "Orders", x: 470, y: 30, color: NODE_COLORS[3] },
  { label: "Payments", x: 470, y: 210, color: NODE_COLORS[5] },
]
const W = 170
const H = 64

function Box({ label, x, y, color }: (typeof NODES)[number]) {
  return (
    <div
      style={{
        position: "absolute",
        left: x,
        top: y,
        width: W,
        height: H,
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        borderRadius: 12,
        background: color.fill,
        border: "1.5px solid rgba(255,255,255,0.12)",
        color: color.text,
        fontSize: 22,
        fontWeight: 600,
      }}
    >
      {label}
    </div>
  )
}

function Line({ x, y, width, height }: { x: number; y: number; width: number; height: number }) {
  return <div style={{ position: "absolute", left: x, top: y, width, height, background: LINE }} />
}

/** Social preview for links to the app (LinkedIn, Slack, email, X). */
export default function OpengraphImage() {
  const midY = 120 + H / 2
  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          flexDirection: "column",
          justifyContent: "space-between",
          padding: "64px 72px",
          background: BG,
          color: PAPER,
          fontFamily: "sans-serif",
        }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: 18 }}>
          <svg width="60" height="60" viewBox="0 0 32 32">
            <path d="M6 9 L19 9 L26 16 L26 27 L6 27 Z" fill="black" fillOpacity="0.55" transform="translate(1.5 1.5)" />
            <path d="M5 7 L19 7 L26 14 L26 25 L5 25 Z" fill={PAPER} />
            <path d="M19 7 L19 14 L26 14 Z" fill={WOOD} />
          </svg>
          <div style={{ fontSize: 34, fontWeight: 700 }}>ArchFlow AI</div>
        </div>

        <div style={{ display: "flex", alignItems: "flex-end", justifyContent: "space-between" }}>
          <div style={{ display: "flex", flexDirection: "column", maxWidth: 470 }}>
            <div style={{ fontSize: 58, fontWeight: 700, lineHeight: 1.08, letterSpacing: -1.5 }}>
              Design system architecture by describing it.
            </div>
            <div style={{ marginTop: 22, fontSize: 24, lineHeight: 1.4, color: "#a0a0b0" }}>
              An AI architect lays it out on a canvas your team edits together in real time.
            </div>
          </div>

          <div style={{ position: "relative", display: "flex", width: 640, height: 300 }}>
            <Line x={W} y={midY - 1} width={230 - W} height={2} />
            <Line x={230 + W} y={midY - 1} width={35} height={2} />
            <Line x={230 + W + 34} y={30 + H / 2} width={2} height={210 - 30} />
            <Line x={230 + W + 34} y={30 + H / 2 - 1} width={470 - (230 + W + 34)} height={2} />
            <Line x={230 + W + 34} y={210 + H / 2 - 1} width={470 - (230 + W + 34)} height={2} />
            {NODES.map((n) => (
              <Box key={n.label} {...n} />
            ))}
          </div>
        </div>
      </div>
    ),
    size
  )
}
