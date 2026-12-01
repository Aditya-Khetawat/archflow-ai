import { getSmoothStepPath, Position } from "@xyflow/react"
import { pickHandles, type Box, type Side } from "@/lib/diagram-layout"
import { NODE_COLORS, SHAPE_DEFAULTS } from "@/types/canvas"
import type { DiagramEdge, DiagramNode } from "./types"

export const EXPORT_PADDING = 40
/** The editor's canvas colour, so exports look like the app. */
export const CANVAS_BACKGROUND = "#080809"

const NODE_STROKE = "rgba(255,255,255,0.1)"
const EDGE_STROKE = "rgba(255,255,255,0.4)"
const FONT = "Geist, Inter, ui-sans-serif, system-ui, sans-serif"

const SIDE_POSITION: Record<Side, Position> = {
  top: Position.Top,
  bottom: Position.Bottom,
  left: Position.Left,
  right: Position.Right,
}

const escapeXml = (s: string) =>
  s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&apos;")

const round = (n: number) => Math.round(n * 10) / 10

/** Canvas data comes from collaborators, so every number is checked before it reaches markup. */
const finite = (v: unknown, fallback: number) => (typeof v === "number" && Number.isFinite(v) ? v : fallback)

function boxOf(n: DiagramNode): Box {
  const fallback = SHAPE_DEFAULTS[n.data.shape ?? "rectangle"] ?? SHAPE_DEFAULTS.rectangle
  const size = (v: unknown, d: number) => {
    const x = finite(v, d)
    return x > 0 ? x : d
  }
  return {
    x: finite(n.position?.x, 0),
    y: finite(n.position?.y, 0),
    width: size(n.width, fallback.width),
    height: size(n.height, fallback.height),
  }
}

function anchor(box: Box, side: Side) {
  switch (side) {
    case "top":
      return { x: box.x + box.width / 2, y: box.y }
    case "bottom":
      return { x: box.x + box.width / 2, y: box.y + box.height }
    case "left":
      return { x: box.x, y: box.y + box.height / 2 }
    case "right":
      return { x: box.x + box.width, y: box.y + box.height / 2 }
  }
}

const isSide = (s: unknown): s is Side => s === "top" || s === "bottom" || s === "left" || s === "right"

function shapeMarkup(n: DiagramNode, b: Box) {
  const fill = n.data.color ?? NODE_COLORS[0].fill
  const paint = `fill="${escapeXml(fill)}" stroke="${NODE_STROKE}" stroke-width="1.5"`
  const { x, y, width: w, height: h } = b
  switch (n.data.shape ?? "rectangle") {
    case "circle":
      return `<ellipse cx="${round(x + w / 2)}" cy="${round(y + h / 2)}" rx="${round(w / 2)}" ry="${round(h / 2)}" ${paint}/>`
    case "diamond":
      return `<polygon points="${round(x + w / 2)},${y} ${x + w},${round(y + h / 2)} ${round(x + w / 2)},${y + h} ${x},${round(y + h / 2)}" ${paint}/>`
    case "hexagon":
      return `<polygon points="${round(x + w * 0.25)},${y} ${round(x + w * 0.75)},${y} ${x + w},${round(y + h / 2)} ${round(x + w * 0.75)},${y + h} ${round(x + w * 0.25)},${y + h} ${x},${round(y + h / 2)}" ${paint}/>`
    case "pill":
      return `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${round(h / 2)}" ${paint}/>`
    case "cylinder": {
      const ry = round(Math.min(15, h * 0.15))
      return (
        `<path d="M${x},${y + ry} L${x},${y + h - ry} A${w / 2},${ry} 0 0 0 ${x + w},${y + h - ry} L${x + w},${y + ry}" ${paint}/>` +
        `<ellipse cx="${round(x + w / 2)}" cy="${y + ry}" rx="${round(w / 2)}" ry="${ry}" ${paint}/>`
      )
    }
    default:
      return `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="8" ${paint}/>`
  }
}

/**
 * Draws the diagram as a standalone vector SVG (real shapes and text, not an HTML
 * snapshot), so it opens and edits cleanly in Figma, Inkscape or a browser.
 * Pass `background: null` for a transparent image.
 */
export function toSvg(
  nodes: DiagramNode[],
  edges: DiagramEdge[],
  { background = CANVAS_BACKGROUND }: { background?: string | null } = {}
): string {
  const boxes = new Map(nodes.map((n) => [n.id, boxOf(n)]))
  const all = [...boxes.values()]
  const minX = all.length ? Math.min(...all.map((b) => b.x)) : 0
  const minY = all.length ? Math.min(...all.map((b) => b.y)) : 0
  const maxX = all.length ? Math.max(...all.map((b) => b.x + b.width)) : 0
  const maxY = all.length ? Math.max(...all.map((b) => b.y + b.height)) : 0
  const width = Math.ceil(maxX - minX + EXPORT_PADDING * 2)
  const height = Math.ceil(maxY - minY + EXPORT_PADDING * 2)

  const parts: string[] = []
  parts.push(
    `<defs><marker id="arrow" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="8" markerHeight="8" orient="auto-start-reverse">` +
      `<path d="M0,0 L10,5 L0,10 z" fill="${EDGE_STROKE}"/></marker></defs>`
  )
  if (background) parts.push(`<rect data-background="" width="${width}" height="${height}" fill="${escapeXml(background)}"/>`)
  parts.push(`<g transform="translate(${round(EXPORT_PADDING - minX)} ${round(EXPORT_PADDING - minY)})">`)

  // Edges first so nodes sit on top of them, as on the canvas.
  const labels: string[] = []
  for (const e of edges) {
    const [from, to] = [boxes.get(e.source), boxes.get(e.target)]
    if (!from || !to) continue
    const picked = pickHandles(from, to)
    const sourceSide = isSide(e.sourceHandle) ? e.sourceHandle : picked.sourceHandle
    const targetSide = isSide(e.targetHandle) ? e.targetHandle : picked.targetHandle
    const s = anchor(from, sourceSide)
    const t = anchor(to, targetSide)
    const [d, labelX, labelY] = getSmoothStepPath({
      sourceX: s.x,
      sourceY: s.y,
      sourcePosition: SIDE_POSITION[sourceSide],
      targetX: t.x,
      targetY: t.y,
      targetPosition: SIDE_POSITION[targetSide],
      borderRadius: 8,
    })
    parts.push(
      `<path data-edge="${escapeXml(e.id)}" d="${d}" fill="none" stroke="${EDGE_STROKE}" stroke-width="1.5" marker-end="url(#arrow)"/>`
    )
    const label = e.data?.label?.trim()
    if (label) {
      const w = Math.ceil(label.length * 6.2 + 14)
      labels.push(
        `<rect x="${round(labelX - w / 2)}" y="${round(labelY - 10)}" width="${w}" height="20" rx="4" fill="#161618" stroke="rgba(255,255,255,0.08)"/>` +
          `<text x="${round(labelX)}" y="${round(labelY)}" text-anchor="middle" dominant-baseline="central" font-family="${FONT}" font-size="11" fill="#A1A1A1">${escapeXml(label)}</text>`
      )
    }
  }

  for (const n of nodes) {
    const b = boxes.get(n.id)!
    const textY = n.data.shape === "cylinder" ? b.y + b.height / 2 + 6 : b.y + b.height / 2
    parts.push(
      `<g data-node="${escapeXml(n.id)}">${shapeMarkup(n, b)}` +
        `<text x="${round(b.x + b.width / 2)}" y="${round(textY)}" text-anchor="middle" dominant-baseline="central" font-family="${FONT}" font-size="13" font-weight="500" fill="${escapeXml(n.data.textColor ?? NODE_COLORS[0].text)}">${escapeXml(n.data.label ?? "")}</text></g>`
    )
  }
  parts.push(...labels, "</g>")

  return `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}">${parts.join("")}</svg>`
}
