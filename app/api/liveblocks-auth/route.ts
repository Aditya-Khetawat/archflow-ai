import { z } from "zod"
import { apiError, parseBody } from "@/lib/api"
import { isDemoRoom } from "@/lib/demo"
import { getLiveblocks, getUserColor } from "@/lib/liveblocks"
import { canEdit, getAccessibleProject, getCurrentProjectIdentity } from "@/lib/project-access"
import { roomParticipant } from "@/lib/room-identity"

const bodySchema = z.object({ room: z.string().min(1) })

/**
 * Issues a Liveblocks access token for exactly one room, after checking project
 * access in our database. Nothing is persisted on the Liveblocks side, so removing
 * a collaborator revokes their access as soon as their current token expires.
 *
 * Viewers get a read-only token, so Liveblocks itself rejects their writes.
 *
 * The public demo room is the one exception: anyone may view it, read-only, and
 * everyone in it (members included) appears anonymously.
 */
export async function POST(request: Request) {
  const body = await parseBody(request, bodySchema)
  if (!body.ok) return body.response
  const { room } = body.data

  const identity = await getCurrentProjectIdentity()
  const project = identity.userId ? await getAccessibleProject(room, identity) : null

  if (!project) {
    if (isDemoRoom(room)) return demoViewerToken(room)
    return identity.userId ? apiError(403, "Forbidden") : apiError(401, "Unauthorized")
  }

  const me = await roomParticipant(identity.userId!, room)
  const session = getLiveblocks().prepareSession(me.id, {
    userInfo: { name: me.name, avatar: me.avatar, color: getUserColor(identity.userId!) },
  })
  session.allow(room, canEdit(project) ? session.FULL_ACCESS : session.READ_ACCESS)

  const { status, body: token } = await session.authorize()
  return new Response(token, { status })
}

async function demoViewerToken(room: string) {
  const viewerId = `demo-viewer-${crypto.randomUUID()}`
  const session = getLiveblocks().prepareSession(viewerId, {
    userInfo: { name: "Demo visitor", avatar: "", color: getUserColor(viewerId) },
  })
  session.allow(room, session.READ_ACCESS)
  const { status, body: token } = await session.authorize()
  return new Response(token, { status })
}
