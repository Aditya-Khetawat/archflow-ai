import styles from "./hero-model.module.css"
import { NODE_COLORS } from "@/types/canvas"

type Shape = "circle" | "rect" | "cylinder" | "pill"
type Block = { id: string; label: string; shape: Shape; x: number; y: number; w: number; h: number; fill: string; text: string; at: number }

// The demo project's own architecture, in the canvas's real palette.
const C = NODE_COLORS
const BLOCKS: Block[] = [
  { id: "client", label: "Web Client", shape: "circle", x: 24, y: 202, w: 84, h: 84, ...C[5], at: 1.15 },
  { id: "gateway", label: "API Gateway", shape: "rect", x: 150, y: 219, w: 128, h: 50, ...C[1], at: 1.3 },
  { id: "shorten", label: "Shortener", shape: "rect", x: 330, y: 132, w: 128, h: 50, ...C[1], at: 1.45 },
  { id: "redirect", label: "Redirect", shape: "rect", x: 330, y: 306, w: 128, h: 50, ...C[1], at: 1.6 },
  { id: "postgres", label: "PostgreSQL", shape: "cylinder", x: 510, y: 122, w: 104, h: 72, ...C[7], at: 1.75 },
  { id: "events", label: "Click events", shape: "pill", x: 330, y: 398, w: 128, h: 40, ...C[3], at: 1.9 },
]
const PROPOSED: Block = { id: "redis", label: "Redis cache", shape: "cylinder", x: 510, y: 296, w: 104, h: 72, ...C[4], at: 2.8 }

const EDGES = [
  { d: "M108 244 H150", at: 1.4 },
  { d: "M278 244 H304 V157 H330", at: 1.55 },
  { d: "M278 244 H304 V331 H330", at: 1.7 },
  { d: "M458 157 H510", at: 1.85 },
  { d: "M394 356 V398", at: 2.0 },
]

const EDGE = "rgba(238,234,225,0.42)"
const RIM = "rgba(238,234,225,0.14)"

function Shape({ b, stroke = RIM, fill = b.fill }: { b: Block; stroke?: string; fill?: string }) {
  if (b.shape === "circle") return <circle cx={b.x + b.w / 2} cy={b.y + b.h / 2} r={b.w / 2} fill={fill} stroke={stroke} />
  if (b.shape === "cylinder") {
    const ry = 10
    return (
      <g>
        <path d={`M${b.x} ${b.y + ry} V${b.y + b.h - ry} A${b.w / 2} ${ry} 0 0 0 ${b.x + b.w} ${b.y + b.h - ry} V${b.y + ry}`} fill={fill} stroke={stroke} />
        <ellipse cx={b.x + b.w / 2} cy={b.y + ry} rx={b.w / 2} ry={ry} fill={fill} stroke={stroke} />
      </g>
    )
  }
  const r = b.shape === "pill" ? b.h / 2 : 9
  return <rect x={b.x} y={b.y} width={b.w} height={b.h} rx={r} fill={fill} stroke={stroke} />
}

function Label({ b }: { b: Block }) {
  return (
    <text
      x={b.x + b.w / 2}
      y={b.y + b.h / 2 + (b.shape === "cylinder" ? 10 : 5)}
      textAnchor="middle"
      fontSize="13.5"
      fontWeight="500"
      fill={b.text}
    >
      {b.label}
    </text>
  )
}

/**
 * The landing page's one authored moment: a described system is built on the
 * baseboard block by block, then the AI's proposed Redis cache arrives as a
 * hovering acrylic piece and is set into place.
 */
export function HeroModel() {
  return (
    <figure className={styles.model}>
      <svg
        viewBox="0 0 640 460"
        className="block h-auto w-full overflow-visible"
        role="img"
        aria-label="A URL shortener architecture being built: a web client calls an API gateway, which routes to a shortener service backed by PostgreSQL and a redirect service that publishes click events. The AI proposes a Redis cache for the redirect service, and it is applied."
      >
        <defs>
          <filter id="lamp" x="-30%" y="-30%" width="170%" height="190%">
            <feDropShadow dx="5" dy="9" stdDeviation="6" floodColor="black" floodOpacity="0.55" />
          </filter>
          <filter id="soft" x="-50%" y="-50%" width="200%" height="200%">
            <feGaussianBlur stdDeviation="9" />
          </filter>
          <marker id="tip" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse">
            <path d="M0 0 L10 5 L0 10 z" fill={EDGE} />
          </marker>
          <marker id="tip-acrylic" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse">
            <path d="M0 0 L10 5 L0 10 z" style={{ fill: "var(--color-diff-add)" }} />
          </marker>
        </defs>

        {/* Your request, on a basswood tag */}
        <g className={styles.place} style={{ animationDelay: "0.15s" }}>
          <rect x="24" y="22" width="436" height="42" rx="7" style={{ fill: "var(--color-accent-wood)" }} filter="url(#lamp)" />
          <text x="44" y="48" fontSize="14.5" fontWeight="500" className={styles.type} style={{ fill: "var(--color-bg-base)", animationDelay: "0.35s" }}>
            Design a URL shortener with click analytics
          </text>
        </g>

        {EDGES.map((e) => (
          <path key={e.d} d={e.d} pathLength={1} fill="none" stroke={EDGE} strokeWidth="1.5" markerEnd="url(#tip)" className={styles.draw} style={{ animationDelay: `${e.at}s` }} />
        ))}

        {BLOCKS.map((b) => (
          <g key={b.id} className={styles.place} style={{ animationDelay: `${b.at}s` }}>
            <g filter="url(#lamp)">
              <Shape b={b} />
            </g>
            <Label b={b} />
          </g>
        ))}

        {/* The AI's proposal: frosted acrylic held above the board, then set down. */}
        <g className={styles.proposal}>
          <path d="M458 331 H510" pathLength={1} fill="none" strokeWidth="1.5" className={styles.proposedEdge} markerEnd="url(#tip-acrylic)" />
          <ellipse cx={PROPOSED.x + PROPOSED.w / 2 + 10} cy={PROPOSED.y + PROPOSED.h + 6} rx="60" ry="12" fill="black" filter="url(#soft)" className={styles.castShadow} />
          <g className={styles.piece}>
            <g className={styles.acrylic}>
              <Shape b={PROPOSED} stroke="var(--color-diff-add)" />
            </g>
            <Label b={PROPOSED} />
          </g>
          <g className={styles.tag}>
            <rect x={PROPOSED.x - 2} y={PROPOSED.y - 40} width="108" height="24" rx="5" style={{ fill: "var(--color-accent-ai)" }} />
            <text x={PROPOSED.x + 52} y={PROPOSED.y - 24} textAnchor="middle" fontSize="11.5" fontWeight="600" fill="white" className={styles.tagProposed}>
              AI proposal
            </text>
            <text x={PROPOSED.x + 52} y={PROPOSED.y - 24} textAnchor="middle" fontSize="11.5" fontWeight="600" fill="white" className={styles.tagApplied}>
              Applied
            </text>
          </g>
        </g>
      </svg>
    </figure>
  )
}
