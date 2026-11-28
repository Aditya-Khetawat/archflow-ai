import { tasks } from "@trigger.dev/sdk/v3"
import { z } from "zod"
import { apiError, parseBody } from "@/lib/api"
import { getLiveblocks } from "@/lib/liveblocks"
import { prisma } from "@/lib/prisma"
import { getAccessibleProject, getCurrentProjectIdentity } from "@/lib/project-access"
import { checkAiRateLimit } from "@/lib/rate-limit"
import type { generateSpec } from "@/trigger/generate-spec"

const bodySchema = z.object({ roomId: z.string().trim().min(1, "roomId is required") })

const MAX_NODES = 200
const MAX_MESSAGES = 60
const MAX_MESSAGE_CHARS = 2000

type StoredNode = { id: string; position?: { x: number; y: number }; data?: { label?: string; shape?: string } }
type StoredEdge = { id: string; source: string; target: string; data?: { label?: string } }
type StoredMessage = { role: "user" | "assistant"; content: string; createdAt: number }
type RoomDocument = {
  flow?: { nodes?: Record<string, StoredNode>; edges?: Record<string, StoredEdge> }
  chat?: Record<string, StoredMessage>
  architect?: Record<string, StoredMessage>
}

/** Builds the spec input from the room's own storage, so clients can't inject or inflate it. */
function specInputFromRoom(doc: RoomDocument) {
  const nodes = Object.values(doc.flow?.nodes ?? {})
    .slice(0, MAX_NODES)
    .map((n) => ({
      id: n.id,
      ...(n.position ? { position: { x: n.position.x, y: n.position.y } } : {}),
      data: { label: n.data?.label ?? "", shape: n.data?.shape ?? "rectangle" },
    }))
  const nodeIds = new Set(nodes.map((n) => n.id))
  const edges = Object.values(doc.flow?.edges ?? {})
    .filter((e) => nodeIds.has(e.source) && nodeIds.has(e.target))
    .map((e) => ({ id: e.id, source: e.source, target: e.target, data: { label: e.data?.label ?? "" } }))
  const chatHistory = [...Object.values(doc.architect ?? {}), ...Object.values(doc.chat ?? {})]
    .sort((a, b) => a.createdAt - b.createdAt)
    .slice(-MAX_MESSAGES)
    .map((m) => ({ role: m.role, content: m.content.slice(0, MAX_MESSAGE_CHARS) }))
  return { nodes, edges, chatHistory }
}

export async function POST(request: Request) {
  const identity = await getCurrentProjectIdentity()
  if (!identity.userId) return apiError(401, "Unauthorized")

  const body = await parseBody(request, bodySchema)
  if (!body.ok) return body.response

  const project = await getAccessibleProject(body.data.roomId, identity)
  if (!project) return apiError(404, "Not found")

  const limited = await checkAiRateLimit(identity.userId)
  if (limited) return limited

  const doc = (await getLiveblocks()
    .getStorageDocument(project.id, "json")
    .catch(() => ({}))) as RoomDocument
  const input = specInputFromRoom(doc)
  if (input.nodes.length === 0) return apiError(400, "Add something to the canvas before generating a spec.")

  let runId: string
  try {
    const handle = await tasks.trigger<typeof generateSpec>("generate-spec", {
      projectId: project.id,
      roomId: project.id,
      ...input,
    })
    runId = handle.id
  } catch (err) {
    console.error("[ai/spec] failed to trigger generate-spec:", err)
    return apiError(502, "Could not start spec generation. Please try again.")
  }

  await prisma.taskRun.create({
    data: { runId, projectId: project.id, userId: identity.userId },
  })

  return Response.json({ runId }, { status: 201 })
}
