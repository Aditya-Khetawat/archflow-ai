import { currentUser } from "@clerk/nextjs/server"
import { z } from "zod"
import { apiError, parseBody } from "@/lib/api"
import { isDemoRoom } from "@/lib/demo"
import { getLiveblocks, getUserColor } from "@/lib/liveblocks"
import { getCurrentProjectIdentity, userHasProjectAccess } from "@/lib/project-access"

const bodySchema = z.object({ room: z.string().min(1) })

/**
 * Issues a Liveblocks access token for exactly one room, after checking project
 * access in our database. Nothing is persisted on the Liveblocks side, so removing
 * a collaborator revokes their access as soon as their current token expires.
 *
 * The public demo room is the one exception: anyone may view it, read-only.
 */
export async function POST(request: Request) {
  const body = await parseBody(request, bodySchema)
  if (!body.ok) return body.response
  const { room } = body.data

  const identity = await getCurrentProjectIdentity()
  const isMember = identity.userId ? await userHasProjectAccess(room, identity) : false

  if (!isMember) {
    if (isDemoRoom(room)) return demoViewerToken(room, identity.userId)
    return identity.userId ? apiError(403, "Forbidden") : apiError(401, "Unauthorized")
  }

  const user = await currentUser()
  const session = getLiveblocks().prepareSession(identity.userId!, {
    userInfo: {
      name: user?.fullName ?? user?.primaryEmailAddress?.emailAddress ?? "Anonymous",
      avatar: user?.imageUrl ?? "",
      color: getUserColor(identity.userId!),
    },
  })
  session.allow(room, session.FULL_ACCESS)

  const { status, body: token } = await session.authorize()
  return new Response(token, { status })
}

async function demoViewerToken(room: string, userId: string | null) {
  const viewerId = `demo-viewer-${userId ?? crypto.randomUUID()}`
  const session = getLiveblocks().prepareSession(viewerId, {
    userInfo: { name: "Demo visitor", avatar: "", color: getUserColor(viewerId) },
  })
  session.allow(room, session.READ_ACCESS)
  const { status, body: token } = await session.authorize()
  return new Response(token, { status })
}
