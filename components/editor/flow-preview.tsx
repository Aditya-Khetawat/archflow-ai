import { NODE_COLORS } from "@/types/canvas"
// Internal viewBox coordinate space — nodes are scaled/offset to fit here.
const VB_W = 500
const VB_H = 280
const VB_PAD = 20

export type PreviewNode = {
  id: string
  position: { x: number; y: number }
  width?: number
  height?: number
  data?: { color?: string; shape?: string }
}
export type PreviewEdge = { id: string; source: string; target: string }

interface FlowPreviewProps {
  nodes: PreviewNode[]
  edges: PreviewEdge[]
  /** Unique per preview on the page; scopes the arrow marker id. */
  idPrefix: string
}

/** Small static SVG rendering of a canvas (templates, version history). */
export function FlowPreview({ nodes, edges, idPrefix }: FlowPreviewProps) {
  if (nodes.length === 0) return null

  const minX = Math.min(...nodes.map((nd) => nd.position.x))
  const minY = Math.min(...nodes.map((nd) => nd.position.y))
  const maxX = Math.max(...nodes.map((nd) => nd.position.x + (nd.width ?? 140)))
  const maxY = Math.max(...nodes.map((nd) => nd.position.y + (nd.height ?? 60)))

  const bw = maxX - minX || 1
  const bh = maxY - minY || 1
  const scale = Math.min(
    (VB_W - VB_PAD * 2) / bw,
    (VB_H - VB_PAD * 2) / bh
  )

  const offsetX = (VB_W - bw * scale) / 2 - minX * scale
  const offsetY = (VB_H - bh * scale) / 2 - minY * scale

  const nodeMap = new Map(nodes.map((nd) => [nd.id, nd]))
  const markerId = `arr-${idPrefix}`

  return (
    // Wrapper keeps the 500:280 aspect ratio at any card width.
    <div className="w-full" style={{ aspectRatio: `${VB_W} / ${VB_H}` }}>
      <svg
        viewBox={`0 0 ${VB_W} ${VB_H}`}
        width="100%"
        height="100%"
        preserveAspectRatio="xMidYMid meet"
        aria-hidden
      >
        <defs>
          <marker
            id={markerId}
            viewBox="0 0 8 8"
            refX="7"
            refY="4"
            markerWidth="5"
            markerHeight="5"
            orient="auto"
          >
            <path d="M 0 0 L 8 4 L 0 8 z" fill="rgba(255,255,255,0.3)" />
          </marker>
        </defs>

        {/* edges drawn before nodes so they sit underneath */}
        {edges.map((edge) => {
          const src = nodeMap.get(edge.source)
          const tgt = nodeMap.get(edge.target)
          if (!src || !tgt) return null
          const sx = (src.position.x + (src.width ?? 140) / 2) * scale + offsetX
          const sy = (src.position.y + (src.height ?? 60) / 2) * scale + offsetY
          const tx = (tgt.position.x + (tgt.width ?? 140) / 2) * scale + offsetX
          const ty = (tgt.position.y + (tgt.height ?? 60) / 2) * scale + offsetY
          return (
            <line
              key={edge.id}
              x1={sx}
              y1={sy}
              x2={tx}
              y2={ty}
              stroke="rgba(255,255,255,0.25)"
              strokeWidth={1.5}
              markerEnd={`url(#${markerId})`}
            />
          )
        })}

        {nodes.map((nd) => {
          const x = nd.position.x * scale + offsetX
          const y = nd.position.y * scale + offsetY
          const nw = (nd.width ?? 140) * scale
          const nh = (nd.height ?? 60) * scale
          const fill = nd.data?.color ?? NODE_COLORS[0].fill
          const stroke = "rgba(255,255,255,0.2)"
          const sw = 1
          const shape = nd.data?.shape ?? "rectangle"

          if (shape === "circle") {
            return (
              <ellipse
                key={nd.id}
                cx={x + nw / 2}
                cy={y + nh / 2}
                rx={nw / 2}
                ry={nh / 2}
                fill={fill}
                stroke={stroke}
                strokeWidth={sw}
              />
            )
          }
          if (shape === "diamond") {
            return (
              <polygon
                key={nd.id}
                points={`${x + nw / 2},${y} ${x + nw},${y + nh / 2} ${x + nw / 2},${y + nh} ${x},${y + nh / 2}`}
                fill={fill}
                stroke={stroke}
                strokeWidth={sw}
              />
            )
          }
          if (shape === "hexagon") {
            return (
              <polygon
                key={nd.id}
                points={`${x + nw * 0.25},${y} ${x + nw * 0.75},${y} ${x + nw},${y + nh / 2} ${x + nw * 0.75},${y + nh} ${x + nw * 0.25},${y + nh} ${x},${y + nh / 2}`}
                fill={fill}
                stroke={stroke}
                strokeWidth={sw}
              />
            )
          }
          if (shape === "pill") {
            return (
              <rect
                key={nd.id}
                x={x}
                y={y}
                width={nw}
                height={nh}
                rx={nh / 2}
                ry={nh / 2}
                fill={fill}
                stroke={stroke}
                strokeWidth={sw}
              />
            )
          }
          // rectangle and cylinder both render as rounded rect
          return (
            <rect
              key={nd.id}
              x={x}
              y={y}
              width={nw}
              height={nh}
              rx={shape === "cylinder" ? Math.min(nw * 0.12, 6) : 4}
              fill={fill}
              stroke={stroke}
              strokeWidth={sw}
            />
          )
        })}
      </svg>
    </div>
  )
}

