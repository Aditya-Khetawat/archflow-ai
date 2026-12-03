import { describe, expect, it } from "vitest"
import { clearSpot, layoutGraph, nodeSize, pickHandles, type Box } from "./diagram-layout"
import { SHAPE_DEFAULTS } from "@/types/canvas"

const box = (x: number, y: number, width = 160, height = 80): Box => ({ x, y, width, height })

const overlaps = (a: Box, b: Box) =>
  a.x < b.x + b.width && b.x < a.x + a.width && a.y < b.y + b.height && b.y < a.y + a.height

describe("pickHandles", () => {
  it("connects side to side when the target is mostly to the right", () => {
    expect(pickHandles(box(0, 0), box(400, 60))).toEqual({ sourceHandle: "right", targetHandle: "left" })
  })

  it("connects right-to-left in the other direction too", () => {
    expect(pickHandles(box(400, 0), box(0, 30))).toEqual({ sourceHandle: "left", targetHandle: "right" })
  })

  it("connects top to bottom when the target is mostly below", () => {
    expect(pickHandles(box(0, 0), box(40, 300))).toEqual({ sourceHandle: "bottom", targetHandle: "top" })
  })

  it("connects bottom to top when the target is mostly above", () => {
    expect(pickHandles(box(0, 300), box(20, 0))).toEqual({ sourceHandle: "top", targetHandle: "bottom" })
  })
})

describe("nodeSize", () => {
  it("uses the shape default for short labels", () => {
    expect(nodeSize("rectangle", "API")).toEqual(SHAPE_DEFAULTS.rectangle)
  })

  it("widens rectangles and pills so long labels fit", () => {
    expect(nodeSize("rectangle", "Payment Reconciliation Worker").width).toBeGreaterThan(SHAPE_DEFAULTS.rectangle.width)
    expect(nodeSize("pill", "Click Events (Kafka) Stream").width).toBeGreaterThan(SHAPE_DEFAULTS.pill.width)
  })

  it("caps the width", () => {
    expect(nodeSize("rectangle", "x".repeat(200)).width).toBeLessThanOrEqual(280)
  })

  // Seen on the demo: "User/Client" in a circle and "Rate Limiter (Gateway)" in a diamond were cut off.
  it("grows circles for long labels and keeps them round", () => {
    const size = nodeSize("circle", "User/Client")
    expect(size.width).toBeGreaterThanOrEqual(Math.ceil("User/Client".length * 7.5 + 48))
    expect(size.height).toBe(size.width)
  })

  it("gives diamonds and hexagons extra room, since their sides slope in toward the label", () => {
    const label = "Rate Limiter (Gateway)"
    const needed = Math.ceil(label.length * 7.5 + 48)
    expect(nodeSize("diamond", label).width).toBeGreaterThan(needed)
    expect(nodeSize("hexagon", label).width).toBeGreaterThan(needed)
    expect(nodeSize("diamond", "Auth")).toEqual(SHAPE_DEFAULTS.diamond)
  })
})

describe("layoutGraph", () => {
  const nodes = ["client", "gateway", "users", "orders", "db"].map((id) => ({ id, width: 160, height: 80 }))
  const edges = [
    { source: "client", target: "gateway" },
    { source: "gateway", target: "users" },
    { source: "gateway", target: "orders" },
    { source: "users", target: "db" },
    { source: "orders", target: "db" },
  ]

  it("places every node without overlaps", () => {
    const positions = layoutGraph(nodes, edges)
    const boxes = nodes.map((n) => ({ ...positions.get(n.id)!, width: n.width, height: n.height }))
    for (let i = 0; i < boxes.length; i++) {
      for (let j = i + 1; j < boxes.length; j++) expect(overlaps(boxes[i], boxes[j])).toBe(false)
    }
  })

  it("flows left to right along edges", () => {
    const p = layoutGraph(nodes, edges)
    expect(p.get("client")!.x).toBeLessThan(p.get("gateway")!.x)
    expect(p.get("gateway")!.x).toBeLessThan(p.get("users")!.x)
    expect(p.get("users")!.x).toBeLessThan(p.get("db")!.x)
  })
})

describe("clearSpot", () => {
  const gateway: Box = { x: 320, y: 150, width: 190, height: 95 }
  const users: Box = { x: 270, y: 345, width: 190, height: 95 }
  const overlaps = (a: Box, b: Box, gap: number) =>
    a.x < b.x + b.width + gap && b.x < a.x + a.width + gap && a.y < b.y + b.height + gap && b.y < a.y + a.height + gap

  it("keeps a position that is already clear", () => {
    expect(clearSpot({ x: 700, y: 600, width: 160, height: 80 }, [gateway, users])).toEqual({ x: 700, y: 600 })
  })

  it("moves a new block off the blocks it would cover, keeping a gap", () => {
    // The AI asked for a cache on top of the API gateway (seen in a real run).
    const cache: Box = { x: 272, y: 200, width: 160, height: 100 }
    const spot = clearSpot(cache, [gateway, users])
    const placed = { ...cache, ...spot }
    expect(overlaps(placed, gateway, 32)).toBe(false)
    expect(overlaps(placed, users, 32)).toBe(false)
  })

  it("takes the nearest clear spot rather than a far one", () => {
    const cache: Box = { x: 330, y: 160, width: 160, height: 80 }
    const spot = clearSpot(cache, [gateway])
    expect(Math.hypot(spot.x - cache.x, spot.y - cache.y)).toBeLessThanOrEqual(gateway.width + 32)
  })

  it("is deterministic", () => {
    const cache: Box = { x: 300, y: 180, width: 160, height: 80 }
    expect(clearSpot(cache, [gateway, users])).toEqual(clearSpot(cache, [gateway, users]))
  })
})
