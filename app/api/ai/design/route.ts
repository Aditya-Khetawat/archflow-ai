import { tasks } from "@trigger.dev/sdk/v3"
import { z } from "zod"
import { apiError, parseBody } from "@/lib/api"
import { logger } from "@/lib/logger"
import { canEdit, getAccessibleProject, getCurrentProjectIdentity, VIEW_ONLY_MESSAGE } from "@/lib/project-access"
import { confirmAiRun, releaseAiRun, reserveAiRun } from "@/lib/rate-limit"
import { roomParticipant } from "@/lib/room-identity"
import { appendRoomMessage } from "@/lib/room-messages"
import type { designAgent } from "@/trigger/design-agent"

const bodySchema = z.object({
  prompt: z.string().trim().min(1, "Prompt is required").max(2000, "Prompt must be 2000 characters or fewer"),
  roomId: z.string().trim().min(1, "roomId is required"),
})

export async function POST(request: Request) {
  const identity = await getCurrentProjectIdentity()
  if (!identity.userId) return apiError(401, "Unauthorized")

  const body = await parseBody(request, bodySchema)
  if (!body.ok) return body.response
  const { prompt, roomId } = body.data

  // The room ID is the project ID; only owners and collaborators may run the agent on it.
  const project = await getAccessibleProject(roomId, identity)
  if (!project) return apiError(404, "Not found")
  if (!canEdit(project)) return apiError(403, VIEW_ONLY_MESSAGE)

  const reservation = await reserveAiRun(identity.userId, project.id)
  if (!reservation.ok) return reservation.response

  let runId: string
  try {
    const handle = await tasks.trigger<typeof designAgent>("design-agent", {
      prompt,
      roomId: project.id,
      userId: identity.userId,
    })
    runId = handle.id
  } catch (err) {
    logger.error("ai.design.trigger_failed", { projectId: project.id, err })
    await releaseAiRun(reservation.reservationId)
    return apiError(502, "Could not start the AI architect. Please try again.")
  }

  await confirmAiRun(reservation.reservationId, runId)

  // Shared conversation: everyone in the room sees the prompt; the agent posts the reply.
  // The run has started; failing to record the prompt must not turn that into an error.
  try {
    const me = await roomParticipant(identity.userId, project.id)
    await appendRoomMessage(project.id, "architect", {
      sender: me.name,
      senderId: me.id,
      role: "user",
      content: prompt,
      createdAt: Date.now(),
    })
  } catch (err) {
    logger.warn("ai.design.prompt_record_failed", { projectId: project.id, err })
  }

  return Response.json({ runId }, { status: 201 })
}
