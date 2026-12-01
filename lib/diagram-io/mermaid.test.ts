import { describe, expect, it } from "vitest"
import { NODE_COLORS } from "@/types/canvas"
import { parseMermaid, toMermaid, MAX_IMPORT_NODES } from "./mermaid"
import type { DiagramEdge, DiagramNode } from "./types"

const node = (id: string, label: string, shape = "rectangle", colorIndex = 0): DiagramNode => ({
  id,
  position: { x: 0, y: 0 },
  width: 160,
  height: 80,
  data: { label, shape: shape as DiagramNode["data"]["shape"], color: NODE_COLORS[colorIndex].fill, textColor: NODE_COLORS[colorIndex].text },
})
const edge = (id: string, source: string, target: string, label = ""): DiagramEdge => ({ id, source, target, data: { label } })

function parsed(text: string) {
  const result = parseMermaid(text)
  if (!result.ok) throw new Error(result.error)
  return result
}
const labels = (r: ReturnType<typeof parsed>) => r.nodes.map((n) => n.data.label).sort()
const links = (r: ReturnType<typeof parsed>) => {
  const label = new Map(r.nodes.map((n) => [n.id, n.data.label]))
  return r.edges.map((e) => `${label.get(e.source)}->${label.get(e.target)}${e.data?.label ? `:${e.data.label}` : ""}`).sort()
}

describe("toMermaid", () => {
  it("writes a left-to-right flowchart with each shape, label and colour", () => {
    const text = toMermaid(
      [node("gw", "API Gateway", "rectangle", 1), node("db", "Orders DB", "cylinder"), node("q", "Valid?", "diamond")],
      [edge("e1", "gw", "db", "SQL")]
    )
    expect(text.split("\n")[0]).toBe("flowchart LR")
    expect(text).toContain('gw["API Gateway"]')
    expect(text).toContain('db[("Orders DB")]')
    expect(text).toContain('q{"Valid?"}')
    expect(text).toContain('gw -->|"SQL"| db')
    expect(text).toContain(`style gw fill:${NODE_COLORS[1].fill},color:${NODE_COLORS[1].text}`)
  })

  it("gives nodes safe ids when canvas ids would break Mermaid", () => {
    const text = toMermaid([node("rectangle-1733-1", "A"), node("end", "B")], [edge("e", "rectangle-1733-1", "end")])
    expect(text).not.toContain("rectangle-1733-1")
    expect(text).not.toMatch(/^\s*end\b/m)
    expect(links(parsed(text))).toEqual(["A->B"])
  })

  it("escapes quotes and brackets in labels", () => {
    const text = toMermaid([node("a", 'Say "hi" [now]')], [])
    expect(parsed(text).nodes[0].data.label).toBe('Say "hi" [now]')
  })

  it("round-trips shapes, labels, colours and edge labels", () => {
    const shapes = ["rectangle", "diamond", "circle", "pill", "cylinder", "hexagon"] as const
    const nodes = shapes.map((s, i) => node(`n${i}`, `Node ${s}`, s, i))
    const edges = [edge("e1", "n0", "n1", "checks"), edge("e2", "n1", "n2")]
    const back = parsed(toMermaid(nodes, edges))

    expect(back.nodes.map((n) => [n.data.label, n.data.shape, n.data.color, n.data.textColor]).sort()).toEqual(
      nodes.map((n) => [n.data.label, n.data.shape, n.data.color, n.data.textColor]).sort()
    )
    expect(links(back)).toEqual(["Node diamond->Node circle", "Node rectangle->Node diamond:checks"])
  })
})

describe("parseMermaid", () => {
  it("reads common flowchart syntax", () => {
    const r = parsed(`graph TD
      %% a comment
      A[Client] --> B(API)
      B -->|reads| C[(Cache)]
      B -- writes --> D[("Primary DB")]
      B -.-> E{{Queue}} ==> F((Worker))
      F --- G{Done?}; G --> H([End])`)

    expect(labels(r)).toEqual(["API", "Cache", "Client", "Done?", "End", "Primary DB", "Queue", "Worker"])
    expect(r.nodes.find((n) => n.data.label === "API")?.data.shape).toBe("pill")
    expect(r.nodes.find((n) => n.data.label === "Cache")?.data.shape).toBe("cylinder")
    expect(r.nodes.find((n) => n.data.label === "Queue")?.data.shape).toBe("hexagon")
    expect(r.nodes.find((n) => n.data.label === "Worker")?.data.shape).toBe("circle")
    expect(r.nodes.find((n) => n.data.label === "Done?")?.data.shape).toBe("diamond")
    expect(links(r)).toEqual([
      "API->Cache:reads",
      "API->Primary DB:writes",
      "API->Queue",
      "Client->API",
      "Done?->End",
      "Queue->Worker",
      "Worker->Done?",
    ])
  })

  it("uses the id as the label for bare nodes and expands &", () => {
    const r = parsed("flowchart LR\n  a & b --> c")
    expect(labels(r)).toEqual(["a", "b", "c"])
    expect(links(r)).toEqual(["a->c", "b->c"])
  })

  it("keeps the first label when a node is declared again without one", () => {
    const r = parsed("flowchart LR\n  a[Alpha] --> b\n  a --> c")
    expect(r.nodes.find((n) => n.id === "a")?.data.label).toBe("Alpha")
  })

  it("applies style colours", () => {
    const r = parsed("flowchart LR\n  a[A]\n  style a fill:#123456,color:#abcdef,stroke:#fff")
    expect(r.nodes[0].data).toEqual(expect.objectContaining({ color: "#123456", textColor: "#abcdef" }))
  })

  it("flattens subgraphs into plain nodes", () => {
    const r = parsed("flowchart LR\n  subgraph Backend\n    a --> b\n  end\n  c --> a")
    expect(labels(r)).toEqual(["a", "b", "c"])
  })

  it("lays nodes out without overlaps and connects edges on facing sides", () => {
    const r = parsed("flowchart LR\n  a --> b --> c\n  a --> c")
    for (let i = 0; i < r.nodes.length; i++) {
      for (let j = i + 1; j < r.nodes.length; j++) {
        const [p, q] = [r.nodes[i], r.nodes[j]]
        const overlap =
          p.position.x < q.position.x + q.width! && q.position.x < p.position.x + p.width! &&
          p.position.y < q.position.y + q.height! && q.position.y < p.position.y + p.height!
        expect(overlap).toBe(false)
      }
    }
    expect(r.edges[0]).toEqual(expect.objectContaining({ sourceHandle: "right", targetHandle: "left", type: "canvasEdge" }))
  })

  it("follows a top-down direction", () => {
    const r = parsed("flowchart TD\n  a --> b")
    const [a, b] = ["a", "b"].map((id) => r.nodes.find((n) => n.id === id)!)
    expect(b.position.y).toBeGreaterThan(a.position.y)
    expect(r.edges[0]).toEqual(expect.objectContaining({ sourceHandle: "bottom", targetHandle: "top" }))
  })

  it.each([
    ["", /empty/i],
    ["sequenceDiagram\n  A->>B: hi", /flowchart/i],
    ["flowchart LR\n  a --> b\n  ??? nonsense", /line 3/i],
    ["flowchart LR", /no nodes/i],
  ])("explains what's wrong with %j", (text, message) => {
    const r = parseMermaid(text)
    expect(r.ok).toBe(false)
    if (!r.ok) expect(r.error).toMatch(message)
  })

  it(`refuses diagrams with more than ${MAX_IMPORT_NODES} nodes`, () => {
    const text = "flowchart LR\n" + Array.from({ length: MAX_IMPORT_NODES + 1 }, (_, i) => `  n${i}`).join("\n")
    const r = parseMermaid(text)
    expect(r.ok).toBe(false)
  })
})
