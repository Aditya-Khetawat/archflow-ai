/**
 * Rebuilds the public demo from a real AI architect conversation.
 *
 *   npx tsx --env-file=.env.local scripts/demo-conversation.ts
 *
 * Saves the current canvas as a named version, clears the board and the
 * conversation, then sends each prompt below through the real `design-agent`
 * Trigger.dev task (the same run the app starts from /api/ai/design) and applies
 * any proposal it makes, as the owner would. Needs a worker for the environment
 * TRIGGER_SECRET_KEY points at (`npx trigger.dev dev` for a dev key).
 */
import { createHash } from "node:crypto"
import { LiveMap, LiveObject } from "@liveblocks/client"
import { runs, tasks } from "@trigger.dev/sdk"
import { getLiveblocks } from "@/lib/liveblocks"
import { prisma } from "@/lib/prisma"
import { applyProposal, discardProposal } from "@/lib/ai-proposal"
import { createVersion, readRoomFlow } from "@/lib/canvas-versions"
import { appendRoomMessage } from "@/lib/room-messages"
import type { designAgent } from "@/trigger/design-agent"

const PROMPTS = [
  "Design a URL shortener with click analytics: an API gateway in front of one service that creates short links and another that handles redirects. Links live in PostgreSQL; clicks stream through Kafka into ClickHouse for reporting.",
  "Redirects are the hot path. Put a Redis cache in front of PostgreSQL for redirect lookups.",
  "Add a rate limiter at the API gateway so link creation can't be abused.",
]

const TERMINAL = new Set(["COMPLETED", "FAILED", "CANCELED", "CRASHED", "SYSTEM_FAILURE", "TIMED_OUT", "EXPIRED"])
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms))

type Root = Parameters<typeof applyProposal>[0] & { set(key: string, value: unknown): void }

async function main() {
  const projectId = process.env.DEMO_PROJECT_ID
  if (!projectId) throw new Error("Set DEMO_PROJECT_ID")
  const project = await prisma.project.findUniqueOrThrow({ where: { id: projectId } })
  const lb = getLiveblocks()

  // Same anonymous identity lib/room-identity.ts gives members in the demo room.
  const owner = { id: `demo-member-${createHash("sha256").update(project.ownerId).digest("hex").slice(0, 16)}`, name: "Project owner" }

  // Keep the canvas that was there before the first rebuild; later runs replace AI work only.
  const BACKUP = "Before the AI rebuild"
  const before = await readRoomFlow(projectId)
  const backedUp = await prisma.canvasVersion.findFirst({ where: { projectId, label: BACKUP }, select: { id: true } })
  if (!backedUp && Object.keys(before.nodes).length > 0) {
    const v = await createVersion({ projectId, kind: "MANUAL", label: BACKUP, author: { id: project.ownerId, name: null }, flow: before })
    console.log(`Saved the current canvas as version ${v.id}`)
  }

  await lb.mutateStorage(projectId, ({ root }) => {
    const r = root as unknown as Root
    discardProposal(r)
    r.set("flow", new LiveObject({ nodes: new LiveMap(), edges: new LiveMap() }))
    r.set("architect", new LiveMap())
    r.set("snapshots", new LiveMap())
  })
  console.log("Cleared the board and the conversation")

  for (const prompt of PROMPTS) {
    console.log(`\n> ${prompt}`)
    const handle = await tasks.trigger<typeof designAgent>("design-agent", { prompt, roomId: projectId, userId: project.ownerId })
    await appendRoomMessage(projectId, "architect", { sender: owner.name, senderId: owner.id, role: "user", content: prompt, createdAt: Date.now() })

    let status = ""
    for (let waited = 0; waited < 6 * 60_000 && !TERMINAL.has(status); waited += 3000) {
      await sleep(3000)
      status = (await runs.retrieve(handle.id)).status
    }
    if (status !== "COMPLETED") throw new Error(`Run ${handle.id} ended ${status || "without finishing"}`)

    let applied = false
    await lb.mutateStorage(projectId, ({ root }) => {
      applied = applyProposal(root as unknown as Root)
    })
    const flow = await readRoomFlow(projectId)
    console.log(`  ${applied ? "applied the proposal" : "built directly"}: ${Object.keys(flow.nodes).length} nodes, ${Object.keys(flow.edges).length} edges`)
  }

  await prisma.$disconnect()
}

main().catch(async (err) => {
  console.error(err)
  await prisma.$disconnect()
  process.exit(1)
})
