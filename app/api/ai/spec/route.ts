import { tasks } from "@trigger.dev/sdk/v3"
import { z } from "zod"
import { apiError, parseBody } from "@/lib/api"
import { logger } from "@/lib/logger"
import { getLiveblocks } from "@/lib/liveblocks"
import { canEdit, getAccessibleProject, getCurrentProjectIdentity, VIEW_ONLY_MESSAGE } from "@/lib/project-access"
import { confirmAiRun, releaseAiRun, reserveAiRun } from "@/lib/rate-limit"
import type { generateSpec } from "@/trigger/generate-spec"

const bodySchema = z.object({ roomId: z.string().trim().min(1, "roomId is required") })

const MAX_NODES = 200
const MAX_EDGES = 400
const MAX_FIELD_CHARS = 200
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

const clip = (value: unknown, max = MAX_FIELD_CHARS) => String(value ?? "").slice(0, max)

/** Builds the spec input from the room's own storage, so clients can't inject or inflate it. */
function specInputFromRoom(doc: RoomDocument) {
  const nodes = Object.values(doc.flow?.nodes ?? {})
    .slice(0, MAX_NODES)
    .map((n) => ({
      id: clip(n.id),
      ...(n.position ? { position: { x: Number(n.position.x) || 0, y: Number(n.position.y) || 0 } } : {}),
      data: { label: clip(n.data?.label), shape: clip(n.data?.shape ?? "rectangle", 20) },
    }))
  const nodeIds = new Set(nodes.map((n) => n.id))
  const edges = Object.values(doc.flow?.edges ?? {})
    .filter((e) => nodeIds.has(clip(e.source)) && nodeIds.has(clip(e.target)))
    .slice(0, MAX_EDGES)
    .map((e) => ({ id: clip(e.id), source: clip(e.source), target: clip(e.target), data: { label: clip(e.data?.label) } }))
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
  if (!canEdit(project)) return apiError(403, VIEW_ONLY_MESSAGE)

  const doc = (await getLiveblocks()
    .getStorageDocument(project.id, "json")
    .catch(() => ({}))) as RoomDocument
  const input = specInputFromRoom(doc)
  if (input.nodes.length === 0) return apiError(400, "Add something to the canvas before generating a spec.")

  const reservation = await reserveAiRun(identity.userId, project.id)
  if (!reservation.ok) return reservation.response

  let runId: string
  try {
    const handle = await tasks.trigger<typeof generateSpec>("generate-spec", {
      projectId: project.id,
      roomId: project.id,
      ...input,
    })
    runId = handle.id
  } catch (err) {
    logger.error("ai.spec.trigger_failed", { projectId: project.id, err })
    await releaseAiRun(reservation.reservationId)
    return apiError(502, "Could not start spec generation. Please try again.")
  }

  await confirmAiRun(reservation.reservationId, runId)

  return Response.json({ runId }, { status: 201 })
}
