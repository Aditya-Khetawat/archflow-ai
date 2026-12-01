import { MarkerType } from "@xyflow/react"
import { layoutGraph, nodeSize, pickHandles, type Box, type LayoutDirection } from "@/lib/diagram-layout"
import { NODE_COLORS, NODE_SHAPES, type CanvasEdge, type CanvasNode, type NodeShape } from "@/types/canvas"
import type { DiagramEdge, DiagramNode } from "./types"

export const MAX_IMPORT_NODES = 200
const MAX_IMPORT_CHARS = 20_000

/** Mermaid's delimiters for each canvas shape. */
const SHAPE_SYNTAX: Record<NodeShape, [string, string]> = {
  rectangle: ["[", "]"],
  diamond: ["{", "}"],
  circle: ["((", "))"],
  pill: ["([", "])"],
  cylinder: ["[(", ")]"],
  hexagon: ["{{", "}}"],
}

/** Words Mermaid treats as keywords, so they can't be node ids. */
const RESERVED = new Set(["end", "graph", "flowchart", "subgraph", "style", "class", "classdef", "click", "linkstyle", "direction", "default"])

const escapeLabel = (label: string) => label.replace(/\r?\n/g, " ").replace(/"/g, "#quot;")
const unescapeLabel = (label: string) => label.replace(/#quot;|&quot;/g, '"').replace(/#35;/g, "#").trim()

/** Writes the canvas as a Mermaid flowchart (shapes, labels, edge labels and colours). */
export function toMermaid(nodes: DiagramNode[], edges: DiagramEdge[]): string {
  const ids = new Map<string, string>()
  const used = new Set<string>()
  nodes.forEach((n, i) => {
    let id = /^[A-Za-z][A-Za-z0-9_]*$/.test(n.id) && !RESERVED.has(n.id.toLowerCase()) ? n.id : `n${i + 1}`
    while (used.has(id)) id = `${id}_`
    used.add(id)
    ids.set(n.id, id)
  })

  const lines = ["flowchart LR"]
  for (const n of nodes) {
    const [open, close] = SHAPE_SYNTAX[n.data.shape ?? "rectangle"] ?? SHAPE_SYNTAX.rectangle
    lines.push(`  ${ids.get(n.id)}${open}"${escapeLabel(n.data.label ?? "")}"${close}`)
  }
  for (const e of edges) {
    const [from, to] = [ids.get(e.source), ids.get(e.target)]
    if (!from || !to) continue
    const label = e.data?.label?.trim()
    lines.push(label ? `  ${from} -->|"${escapeLabel(label)}"| ${to}` : `  ${from} --> ${to}`)
  }
  for (const n of nodes) {
    if (n.data.color) lines.push(`  style ${ids.get(n.id)} fill:${n.data.color}${n.data.textColor ? `,color:${n.data.textColor}` : ""}`)
  }
  return lines.join("\n") + "\n"
}

export type ParseResult = { ok: true; nodes: CanvasNode[]; edges: CanvasEdge[] } | { ok: false; error: string }

/** Openers to try, longest first, with the shape they make and their closer. */
const OPENERS: [string, string, NodeShape][] = [
  ["((", "))", "circle"],
  ["([", "])", "pill"],
  ["[(", ")]", "cylinder"],
  ["[[", "]]", "rectangle"],
  ["{{", "}}", "hexagon"],
  ["[/", "/]", "rectangle"],
  ["[\\", "\\]", "rectangle"],
  ["[", "]", "rectangle"],
  ["(", ")", "pill"],
  ["{", "}", "diamond"],
  [">", "]", "rectangle"],
]

/** Link syntax: plain arrows first, so "-->" is never read as the start of "-- text -->". */
const PLAIN_LINKS = [/^<?-{2,}>/, /^<?={2,}>/, /^<?-\.+->/, /^-{3,}/, /^={3,}/, /^-\.+-/, /^--[ox]/]
const TEXT_LINKS = [/^--(?![->])\s*(.+?)\s*-{2,}[>-]/, /^==(?![=>])\s*(.+?)\s*={2,}[>=]/, /^-\.(?!-)\s*(.+?)\s*\.+-[>-]?/]

type ParsedNode = { label?: string; shape?: NodeShape }
type Cursor = { text: string; i: number }

const skipSpace = (c: Cursor) => {
  while (c.i < c.text.length && /\s/.test(c.text[c.i])) c.i++
}

function readNode(c: Cursor, nodes: Map<string, ParsedNode>): string | null {
  skipSpace(c)
  const id = /^[\p{L}\p{N}_]+/u.exec(c.text.slice(c.i))?.[0]
  if (!id) return null
  c.i += id.length

  const rest = c.text.slice(c.i)
  const opener = OPENERS.find(([open]) => rest.startsWith(open))
  let declared: ParsedNode = {}
  if (opener) {
    const [open, close, shape] = opener
    let j = c.i + open.length
    let label: string
    if (c.text[j] === '"') {
      const end = c.text.indexOf('"', j + 1)
      if (end < 0) return null
      label = c.text.slice(j + 1, end)
      j = end + 1
      if (!c.text.startsWith(close, j)) return null
    } else {
      const end = c.text.indexOf(close, j)
      if (end < 0) return null
      label = c.text.slice(j, end)
      j = end
    }
    c.i = j + close.length
    declared = { label: unescapeLabel(label), shape }
  }

  const existing = nodes.get(id)
  if (!existing) nodes.set(id, declared)
  else if (declared.label !== undefined && existing.label === undefined) nodes.set(id, declared)
  return id
}

function readGroup(c: Cursor, nodes: Map<string, ParsedNode>): string[] | null {
  const group: string[] = []
  for (;;) {
    const id = readNode(c, nodes)
    if (!id) return null
    group.push(id)
    skipSpace(c)
    if (c.text[c.i] !== "&") return group
    c.i++
  }
}

function readLink(c: Cursor): { label: string } | null {
  skipSpace(c)
  const rest = c.text.slice(c.i)
  for (const re of PLAIN_LINKS) {
    const m = re.exec(rest)
    if (!m) continue
    c.i += m[0].length
    const pipe = /^\s*\|([^|]*)\|/.exec(c.text.slice(c.i))
    if (pipe) {
      c.i += pipe[0].length
      return { label: unescapeLabel(pipe[1].replace(/^\s*"|"\s*$/g, "")) }
    }
    return { label: "" }
  }
  for (const re of TEXT_LINKS) {
    const m = re.exec(rest)
    if (!m) continue
    c.i += m[0].length
    return { label: unescapeLabel(m[1].replace(/^"|"$/g, "")) }
  }
  return null
}

/** Splits a line into statements on ";" outside quotes. */
function statements(line: string): string[] {
  const out: string[] = []
  let current = ""
  let quoted = false
  for (const ch of line) {
    if (ch === '"') quoted = !quoted
    if (ch === ";" && !quoted) {
      out.push(current)
      current = ""
    } else current += ch
  }
  out.push(current)
  return out.map((s) => s.trim()).filter(Boolean)
}

const DIRECTIONS: Record<string, LayoutDirection> = { LR: "LR", RL: "RL", TB: "TB", TD: "TB", BT: "BT" }
const HEX = /^#[0-9a-f]{3,8}$/i

/**
 * Reads a Mermaid flowchart into canvas nodes and edges, laid out with dagre.
 * Supports the common flowchart subset; subgraphs are flattened.
 */
export function parseMermaid(input: string): ParseResult {
  const text = input.trim()
  if (!text) return { ok: false, error: "The Mermaid text is empty." }
  if (text.length > MAX_IMPORT_CHARS) return { ok: false, error: "This diagram is too long to import." }

  const lines = text.split(/\r?\n/)
  const headerIndex = lines.findIndex((l) => l.trim() && !l.trim().startsWith("%%"))
  const header = /^(?:flowchart|graph)(?:\s+(TB|TD|BT|RL|LR))?\s*;?$/i.exec(lines[headerIndex].trim())
  if (!header) {
    return { ok: false, error: "Only Mermaid flowcharts can be imported. The first line should start with `flowchart` or `graph`." }
  }
  const direction = DIRECTIONS[(header[1] ?? "LR").toUpperCase()]

  const nodes = new Map<string, ParsedNode>()
  const links: { source: string; target: string; label: string }[] = []
  const styles = new Map<string, { fill?: string; color?: string }>()

  for (let n = headerIndex + 1; n < lines.length; n++) {
    const line = lines[n].replace(/%%.*$/, "")
    for (const statement of statements(line)) {
      if (/^(subgraph\b|end$|direction\s)/i.test(statement)) continue
      if (/^(classDef|class|linkStyle|click)\b/i.test(statement)) continue

      const style = /^style\s+([\p{L}\p{N}_]+)\s+(.+)$/iu.exec(statement)
      if (style) {
        const props = Object.fromEntries(style[2].split(",").map((p) => p.split(":").map((s) => s.trim())))
        styles.set(style[1], {
          fill: HEX.test(props.fill ?? "") ? props.fill : undefined,
          color: HEX.test(props.color ?? "") ? props.color : undefined,
        })
        continue
      }

      const c: Cursor = { text: statement, i: 0 }
      let group = readGroup(c, nodes)
      const fail = (): ParseResult => ({ ok: false, error: `Line ${n + 1}: couldn't read "${statement.slice(0, 60)}".` })
      if (!group) return fail()
      for (;;) {
        skipSpace(c)
        if (c.i >= c.text.length) break
        const link = readLink(c)
        if (!link) return fail()
        const next = readGroup(c, nodes)
        if (!next) return fail()
        for (const source of group) for (const target of next) links.push({ source, target, label: link.label })
        group = next
      }
    }
  }

  if (nodes.size === 0) return { ok: false, error: "No nodes found in this diagram." }
  if (nodes.size > MAX_IMPORT_NODES) {
    return { ok: false, error: `This diagram has ${nodes.size} nodes; ArchFlow imports up to ${MAX_IMPORT_NODES}.` }
  }

  const sized = [...nodes].map(([id, n]) => {
    const shape = n.shape && (NODE_SHAPES as readonly string[]).includes(n.shape) ? n.shape : "rectangle"
    const label = n.label ?? id
    return { id, shape, label, ...nodeSize(shape, label) }
  })
  const positions = layoutGraph(sized, links, direction)
  const boxes = new Map<string, Box>()

  const canvasNodes: CanvasNode[] = sized.map(({ id, shape, label, width, height }) => {
    const position = positions.get(id) ?? { x: 0, y: 0 }
    boxes.set(id, { ...position, width, height })
    const style = styles.get(id)
    return {
      id,
      type: "canvasNode",
      position,
      width,
      height,
      data: {
        label,
        shape,
        color: style?.fill ?? NODE_COLORS[0].fill,
        textColor: style?.color ?? NODE_COLORS[0].text,
      },
    }
  })

  const canvasEdges: CanvasEdge[] = links.map((l, i) => ({
    id: `e${i + 1}-${l.source}-${l.target}`,
    type: "canvasEdge",
    source: l.source,
    target: l.target,
    ...pickHandles(boxes.get(l.source)!, boxes.get(l.target)!),
    data: { label: l.label },
    markerEnd: { type: MarkerType.ArrowClosed, color: "rgba(255,255,255,0.4)", width: 16, height: 16 },
  }))

  return { ok: true, nodes: canvasNodes, edges: canvasEdges }
}
