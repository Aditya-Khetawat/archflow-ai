/**
 * Creates the public read-only demo project and fills its canvas.
 *
 *   npx tsx --env-file=.env.local scripts/seed-demo.ts <owner-clerk-user-id>
 *
 * Prints the project ID; set it as DEMO_PROJECT_ID to enable /demo.
 * The owner keeps full access and can refine the demo (including with the AI architect).
 */
import { LiveMap, LiveObject } from "@liveblocks/client"
import { getLiveblocks } from "@/lib/liveblocks"
import { prisma } from "@/lib/prisma"
import { EDGE_SYNC_CONFIG, NODE_SYNC_CONFIG } from "@/lib/canvas-snapshots"
import { NODE_COLORS, SHAPE_DEFAULTS, type NodeShape } from "@/types/canvas"

type Side = "top" | "bottom" | "left" | "right"

const nodes: Array<{ id: string; label: string; shape: NodeShape; color: number; x: number; y: number }> = [
  { id: "client", label: "Web Client", shape: "circle", color: 5, x: 0, y: 160 },
  { id: "gateway", label: "API Gateway", shape: "rectangle", color: 1, x: 180, y: 170 },
  { id: "shorten", label: "Shortening Service", shape: "rectangle", color: 1, x: 440, y: 40 },
  { id: "redirect", label: "Redirect Service", shape: "rectangle", color: 1, x: 440, y: 300 },
  { id: "postgres", label: "PostgreSQL", shape: "cylinder", color: 7, x: 720, y: 30 },
  { id: "redis", label: "Redis Cache", shape: "cylinder", color: 4, x: 720, y: 290 },
  { id: "kafka", label: "Click Events (Kafka)", shape: "pill", color: 3, x: 440, y: 480 },
  { id: "analytics", label: "Analytics Service", shape: "rectangle", color: 6, x: 720, y: 476 },
  { id: "warehouse", label: "ClickHouse", shape: "cylinder", color: 7, x: 990, y: 466 },
]

const edges: Array<[string, Side, string, Side, string]> = [
  ["client", "right", "gateway", "left", "HTTPS"],
  ["gateway", "right", "shorten", "left", "POST /shorten"],
  ["gateway", "right", "redirect", "left", "GET /:code"],
  ["shorten", "right", "postgres", "left", "Insert mapping"],
  ["redirect", "right", "redis", "left", "Lookup"],
  ["redis", "top", "postgres", "bottom", "Cache miss"],
  ["redirect", "bottom", "kafka", "top", "Click event"],
  ["kafka", "right", "analytics", "left", "Consume"],
  ["analytics", "right", "warehouse", "left", "Aggregate"],
]

async function main() {
  const ownerId = process.argv[2]
  if (!ownerId) throw new Error("Usage: seed-demo.ts <owner-clerk-user-id>")

  const project = await prisma.project.create({
    data: { ownerId, name: "Demo · URL Shortener", description: "Public read-only demo" },
  })
  const lb = getLiveblocks()
  await lb.createRoom(project.id, { defaultAccesses: [] })

  await lb.mutateStorage(project.id, ({ root }) => {
    const nodeMap = new LiveMap()
    for (const n of nodes) {
      const color = NODE_COLORS[n.color]
      const size = SHAPE_DEFAULTS[n.shape]
      nodeMap.set(
        n.id,
        LiveObject.from(
          {
            id: n.id,
            type: "canvasNode",
            position: { x: n.x, y: n.y },
            data: { label: n.label, color: color.fill, textColor: color.text, shape: n.shape },
            width: size.width,
            height: size.height,
          },
          NODE_SYNC_CONFIG
        )
      )
    }
    const edgeMap = new LiveMap()
    for (const [source, sourceHandle, target, targetHandle, label] of edges) {
      const id = `${source}-${target}`
      edgeMap.set(
        id,
        LiveObject.from(
          {
            id,
            type: "canvasEdge",
            source,
            target,
            sourceHandle,
            targetHandle,
            data: { label },
            markerEnd: { type: "arrowclosed", color: "rgba(255,255,255,0.4)", width: 16, height: 16 },
          },
          EDGE_SYNC_CONFIG
        )
      )
    }
    const r = root as unknown as { set(key: string, value: unknown): void }
    r.set("flow", new LiveObject({ nodes: nodeMap, edges: edgeMap }))
    r.set("chat", new LiveMap())
    r.set("architect", new LiveMap())
    r.set("snapshots", new LiveMap())
  })

  console.log(`Demo project created: ${project.id}`)
  console.log(`Set DEMO_PROJECT_ID=${project.id} to enable /demo.`)
  await prisma.$disconnect()
}

main().catch((err) => {
  console.error(err)
  process.exit(1)
})
