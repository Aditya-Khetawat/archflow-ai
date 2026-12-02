import styles from "./hero-model.module.css"
import { NODE_COLORS } from "@/types/canvas"

type Shape = "circle" | "rect" | "cylinder" | "pill"
type Block = { id: string; label: string; shape: Shape; x: number; y: number; w: number; h: number; fill: string; text: string }

// The demo project's own architecture, in the canvas's real palette.
const C = NODE_COLORS
const BLOCKS: Block[] = [
  { id: "client", label: "Web Client", shape: "circle", x: 24, y: 202, w: 84, h: 84, ...C[5] },
  { id: "gateway", label: "API Gateway", shape: "rect", x: 150, y: 219, w: 128, h: 50, ...C[1] },
  { id: "shorten", label: "Shortener", shape: "rect", x: 330, y: 132, w: 128, h: 50, ...C[1] },
  { id: "redirect", label: "Redirect", shape: "rect", x: 330, y: 306, w: 128, h: 50, ...C[1] },
  { id: "postgres", label: "PostgreSQL", shape: "cylinder", x: 510, y: 122, w: 104, h: 72, ...C[7] },
  { id: "events", label: "Click events", shape: "pill", x: 330, y: 398, w: 128, h: 40, ...C[3] },
]
const PROPOSED: Block = { id: "redis", label: "Redis cache", shape: "cylinder", x: 510, y: 296, w: 104, h: 72, ...C[4] }

const EDGES = [
  { d: "M108 244 H150" },
  { d: "M278 244 H304 V157 H330" },
  { d: "M278 244 H304 V331 H330" },
  { d: "M458 157 H510" },
  { d: "M394 356 V398" },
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

const ACRYLIC_FILL = "rgba(143,208,226,0.14)"
const LABEL =
  "A URL shortener architecture: a web client calls an API gateway, which routes to a shortener service backed by PostgreSQL and a redirect service that publishes click events. The AI proposes a Redis cache for the redirect service, and it is applied."

function Model({ id, viewBox, withRequest, className }: { id: string; viewBox: string; withRequest: boolean; className: string }) {
  const lamp = `url(#${id}-lamp)`
  return (
    <svg viewBox={viewBox} className={`h-auto w-full overflow-visible ${className}`} role="img" aria-label={LABEL}>
      <defs>
        <filter id={`${id}-lamp`} x="-30%" y="-30%" width="170%" height="190%">
          <feDropShadow dx="5" dy="9" stdDeviation="6" floodColor="black" floodOpacity="0.55" />
        </filter>
        <filter id={`${id}-soft`} x="-50%" y="-50%" width="200%" height="200%">
          <feGaussianBlur stdDeviation="9" />
        </filter>
        <marker id={`${id}-tip`} viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse">
          <path d="M0 0 L10 5 L0 10 z" fill={EDGE} />
        </marker>
      </defs>

      {/* Your request, on a basswood tag */}
      {withRequest ? (
        <g>
          <rect x="24" y="22" width="436" height="42" rx="7" style={{ fill: "var(--color-accent-wood)" }} filter={lamp} />
          <text x="44" y="48" fontSize="14.5" fontWeight="500" className={styles.type} style={{ fill: "var(--color-bg-base)" }}>
            Design a URL shortener with click analytics
          </text>
        </g>
      ) : null}

      {EDGES.map((e) => (
        <path key={e.d} d={e.d} fill="none" stroke={EDGE} strokeWidth="1.5" markerEnd={`url(#${id}-tip)`} />
      ))}

      {BLOCKS.map((b) => (
        <g key={b.id}>
          <g filter={lamp}>
            <Shape b={b} />
          </g>
          <Label b={b} />
        </g>
      ))}

      {/* The AI's proposal: a clear acrylic piece held above the board, then set down as a real block. */}
      <g className={styles.proposal}>
        <path d="M458 331 H510" fill="none" strokeWidth="1.5" stroke={EDGE} className={styles.proposedEdge} />
        <path d="M499.5 325.75 L510 331 L499.5 336.25 z" fill={EDGE} className={styles.proposedTip} />
        <ellipse cx={PROPOSED.x + PROPOSED.w / 2 + 10} cy={PROPOSED.y + PROPOSED.h + 6} rx="60" ry="12" fill="black" filter={`url(#${id}-soft)`} className={styles.castShadow} />
        <g className={styles.piece}>
          <g className={styles.solid} filter={lamp}>
            <Shape b={PROPOSED} />
          </g>
          <g className={styles.acrylic}>
            <Shape b={PROPOSED} fill={ACRYLIC_FILL} stroke="var(--color-diff-add)" />
            <path d={`M${PROPOSED.x + 8} ${PROPOSED.y + 3} Q${PROPOSED.x + 30} ${PROPOSED.y - 3} ${PROPOSED.x + 52} ${PROPOSED.y - 3}`} fill="none" stroke="white" strokeOpacity="0.35" strokeWidth="1.25" strokeLinecap="round" />
          </g>
          <Label b={PROPOSED} />
        </g>
        {/* The tag stays: the piece the AI added remains marked after it is applied. */}
        <g>
          <rect x={PROPOSED.x - 2} y={PROPOSED.y - 40} width="108" height="24" rx="5" strokeWidth="1" fill="none" stroke="rgba(238,234,225,0.28)" className={styles.tagRect} />
          <text x={PROPOSED.x + 52} y={PROPOSED.y - 24} textAnchor="middle" fontSize="11.5" fontWeight="600" fill="none" className={styles.tagProposed}>
            AI proposal
          </text>
          <text x={PROPOSED.x + 52} y={PROPOSED.y - 24} textAnchor="middle" fontSize="11.5" fontWeight="600" fill="rgba(238,234,225,0.8)" className={styles.tagApplied}>
            Added by AI
          </text>
        </g>
      </g>
    </svg>
  )
}

/**
 * The landing page's one authored moment: the described system is already on
 * the baseboard; the AI's proposed Redis cache arrives as a hovering acrylic
 * piece and is set into place. Phones get a crop around that piece, so its
 * labels stay legible, with the request tag set as text above it.
 */
export function HeroModel() {
  return (
    <figure className={styles.model}>
      <p className="mb-4 inline-block rounded-md bg-accent-wood px-3 py-2 text-sm font-medium text-bg-base shadow-[var(--shadow-block)] sm:hidden">
        Design a URL shortener with click analytics
      </p>
      <Model id="hm" viewBox="0 0 640 460" withRequest className="hidden sm:block" />
      <Model id="hm-sm" viewBox="300 104 340 346" withRequest={false} className="block sm:hidden" />
    </figure>
  )
}
