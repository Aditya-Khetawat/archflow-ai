import { describe, expect, it } from "vitest"
import { toSvg, EXPORT_PADDING } from "./svg"
import type { DiagramEdge, DiagramNode } from "./types"

const node = (id: string, label: string, x: number, y: number, shape = "rectangle"): DiagramNode => ({
  id,
  position: { x, y },
  width: 160,
  height: 80,
  data: { label, shape: shape as DiagramNode["data"]["shape"], color: "#10233D", textColor: "#52A8FF" },
})

describe("toSvg", () => {
  it("frames the diagram with padding", () => {
    const svg = toSvg([node("a", "A", 100, 50), node("b", "B", 400, 250)], [])
    const width = 400 + 160 - 100 + EXPORT_PADDING * 2
    const height = 250 + 80 - 50 + EXPORT_PADDING * 2
    expect(svg).toMatch(new RegExp(`^<svg[^>]*viewBox="0 0 ${width} ${height}"`))
    expect(svg).toContain(`width="${width}"`)
  })

  it("draws every node label, escaped", () => {
    const svg = toSvg([node("a", "Cache <Redis> & co", 0, 0)], [])
    expect(svg).toContain("Cache &lt;Redis&gt; &amp; co")
    expect(svg).not.toContain("<Redis>")
  })

  it("draws each shape as vector geometry", () => {
    const shapes = ["rectangle", "diamond", "circle", "pill", "cylinder", "hexagon"]
    const svg = toSvg(shapes.map((s, i) => node(s, s, i * 200, 0, s)), [])
    expect(svg.match(/<polygon/g)?.length).toBe(2) // diamond + hexagon
    expect(svg).toMatch(/<ellipse/) // circle and cylinder
    expect(svg.match(/data-node=/g)?.length).toBe(6)
  })

  it("draws edges with arrowheads and their labels", () => {
    const edges: DiagramEdge[] = [{ id: "e1", source: "a", target: "b", data: { label: "HTTPS" } }]
    const svg = toSvg([node("a", "A", 0, 0), node("b", "B", 400, 0)], edges)
    expect(svg).toMatch(/<path[^>]*data-edge="e1"[^>]*marker-end="url\(#arrow\)"/)
    expect(svg).toContain(">HTTPS</text>")
  })

  it("skips edges whose nodes are missing", () => {
    const svg = toSvg([node("a", "A", 0, 0)], [{ id: "e1", source: "a", target: "ghost" }])
    expect(svg).not.toContain('data-edge="e1"')
  })

  it("paints the canvas background unless asked to be transparent", () => {
    expect(toSvg([node("a", "A", 0, 0)], [])).toMatch(/<rect[^>]*data-background/)
    expect(toSvg([node("a", "A", 0, 0)], [], { background: null })).not.toMatch(/data-background/)
  })

  it("never lets stored coordinates or sizes inject markup", () => {
    const evil = { ...node("a", "A", 0, 0), position: { x: '1" onload="alert(1)' as unknown as number, y: 0 }, width: "<script>" as unknown as number }
    const svg = toSvg([evil, node("b", "B", 300, 0)], [{ id: "e", source: "a", target: "b" }])
    expect(svg).not.toMatch(/onload|<script/)
    expect(svg).not.toContain("NaN")
  })

  it("produces an empty but valid image for an empty canvas", () => {
    expect(toSvg([], [])).toMatch(/^<svg[^>]*viewBox="0 0 \d+ \d+"[\s\S]*<\/svg>$/)
  })
})
