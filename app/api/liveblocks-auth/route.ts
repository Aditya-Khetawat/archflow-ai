import { currentUser } from "@clerk/nextjs/server"
import { z } from "zod"
import { apiError, parseBody } from "@/lib/api"
import { getLiveblocks, getUserColor } from "@/lib/liveblocks"
import { getCurrentProjectIdentity, userHasProjectAccess } from "@/lib/project-access"

const bodySchema = z.object({ room: z.string().min(1) })

/**
 * Issues a Liveblocks access token for exactly one room, after checking project
 * access in our database. Nothing is persisted on the Liveblocks side, so removing
 * a collaborator revokes their access as soon as their current token expires.
 */
export async function POST(request: Request) {
  const identity = await getCurrentProjectIdentity()
  if (!identity.userId) return apiError(401, "Unauthorized")

  const body = await parseBody(request, bodySchema)
  if (!body.ok) return body.response
  const { room } = body.data

  if (!(await userHasProjectAccess(room, identity))) return apiError(403, "Forbidden")

  const user = await currentUser()
  const session = getLiveblocks().prepareSession(identity.userId, {
    userInfo: {
      name: user?.fullName ?? user?.primaryEmailAddress?.emailAddress ?? "Anonymous",
      avatar: user?.imageUrl ?? "",
      color: getUserColor(identity.userId),
    },
  })
  session.allow(room, session.FULL_ACCESS)

  const { status, body: token } = await session.authorize()
  return new Response(token, { status })
}
