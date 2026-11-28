import styles from "./hero-diagram.module.css"

type Shape = "circle" | "rect" | "cylinder" | "pill"
type DiagramNode = {
  id: string
  label: string
  shape: Shape
  x: number
  y: number
  w: number
  h: number
  fill: string
  text: string
  at: number // seconds into the sequence
}

// Same shapes and palette as the real canvas (types/canvas.ts NODE_COLORS).
const NODES: DiagramNode[] = [
  { id: "client", label: "Web Client", shape: "circle", x: 20, y: 186, w: 76, h: 76, fill: "#3A1726", text: "#F75F8F", at: 1.0 },
  { id: "gateway", label: "API Gateway", shape: "rect", x: 128, y: 200, w: 112, h: 48, fill: "#10233D", text: "#52A8FF", at: 1.2 },
  { id: "shorten", label: "Shortener", shape: "rect", x: 286, y: 118, w: 112, h: 48, fill: "#10233D", text: "#52A8FF", at: 1.45 },
  { id: "redirect", label: "Redirect", shape: "rect", x: 286, y: 282, w: 112, h: 48, fill: "#10233D", text: "#52A8FF", at: 1.6 },
  { id: "postgres", label: "PostgreSQL", shape: "cylinder", x: 444, y: 110, w: 96, h: 64, fill: "#062822", text: "#0AC7B4", at: 1.85 },
  { id: "redis", label: "Redis", shape: "cylinder", x: 444, y: 274, w: 96, h: 64, fill: "#3C1618", text: "#FF6166", at: 2.0 },
  { id: "kafka", label: "Click events", shape: "pill", x: 286, y: 380, w: 112, h: 40, fill: "#331B00", text: "#FF990A", at: 2.2 },
]

// Orthogonal paths between node edges; each draws after its target appears.
const EDGES: { d: string; at: number }[] = [
  { d: "M96 224 H128", at: 1.3 },
  { d: "M240 224 H263 V142 H286", at: 1.55 },
  { d: "M240 224 H263 V306 H286", at: 1.7 },
  { d: "M398 142 H444", at: 1.95 },
  { d: "M398 306 H444", at: 2.1 },
  { d: "M492 274 V174", at: 2.25 },
  { d: "M342 330 V380", at: 2.3 },
]

function NodeShape({ n }: { n: DiagramNode }) {
  const stroke = "rgba(255,255,255,0.12)"
  if (n.shape === "circle") {
    return <circle cx={n.x + n.w / 2} cy={n.y + n.h / 2} r={n.w / 2} fill={n.fill} stroke={stroke} />
  }
  if (n.shape === "cylinder") {
    const ry = 9
    return (
      <g>
        <path
          d={`M${n.x} ${n.y + ry} V${n.y + n.h - ry} A${n.w / 2} ${ry} 0 0 0 ${n.x + n.w} ${n.y + n.h - ry} V${n.y + ry}`}
          fill={n.fill}
          stroke={stroke}
        />
        <ellipse cx={n.x + n.w / 2} cy={n.y + ry} rx={n.w / 2} ry={ry} fill={n.fill} stroke={stroke} />
      </g>
    )
  }
  const r = n.shape === "pill" ? n.h / 2 : 10
  return <rect x={n.x} y={n.y} width={n.w} height={n.h} rx={r} fill={n.fill} stroke={stroke} />
}

/** The landing page's one animated moment: a prompt becomes a diagram. */
export function HeroDiagram() {
  return (
    <figure className="relative overflow-hidden rounded-2xl border border-border-default bg-bg-surface">
      <svg
        viewBox="0 0 560 450"
        className="block h-auto w-full"
        role="img"
        aria-label="A URL shortener architecture: a web client calls an API gateway, which routes to a shortener service backed by PostgreSQL and a redirect service backed by a Redis cache that publishes click events."
      >
        <defs>
          <pattern id="dots" width="20" height="20" patternUnits="userSpaceOnUse">
            <circle cx="1" cy="1" r="1" fill="#2a2a30" />
          </pattern>
          <marker id="arrow" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse">
            <path d="M0 0 L10 5 L0 10 z" fill="rgba(255,255,255,0.45)" />
          </marker>
        </defs>
        <rect width="560" height="450" fill="url(#dots)" />

        <g className={styles.appear} style={{ animationDelay: "0.15s" }}>
          <rect x="20" y="22" width="400" height="40" rx="20" fill="#62C073" />
          <text x="40" y="47" fontSize="14" fontWeight="500" fill="#fff" className={styles.typing} style={{ animationDelay: "0.35s" }}>
            Design a URL shortener with caching and analytics
          </text>
        </g>

        {EDGES.map((e) => (
          <path
            key={e.d}
            d={e.d}
            pathLength={1}
            fill="none"
            stroke="rgba(255,255,255,0.35)"
            strokeWidth="1.5"
            markerEnd="url(#arrow)"
            className={styles.draw}
            style={{ animationDelay: `${e.at}s` }}
          />
        ))}

        {NODES.map((n) => (
          <g key={n.id} className={styles.appear} style={{ animationDelay: `${n.at}s` }}>
            <NodeShape n={n} />
            <text
              x={n.x + n.w / 2}
              y={n.y + n.h / 2 + (n.shape === "cylinder" ? 9 : 5)}
              textAnchor="middle"
              fontSize="13"
              fontWeight="500"
              fill={n.text}
            >
              {n.label}
            </text>
          </g>
        ))}
      </svg>
    </figure>
  )
}
