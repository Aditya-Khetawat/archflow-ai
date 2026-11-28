import { createHash } from "node:crypto"
import { currentUser } from "@clerk/nextjs/server"
import { z } from "zod"
import { apiError, parseBody } from "@/lib/api"
import { isDemoRoom } from "@/lib/demo"
import { getLiveblocks, getUserColor } from "@/lib/liveblocks"
import { getCurrentProjectIdentity, userHasProjectAccess } from "@/lib/project-access"

const bodySchema = z.object({ room: z.string().min(1) })

/** Stable, non-reversible ID for the public demo room, so Clerk user IDs never reach other viewers. */
const pseudonym = (userId: string) => createHash("sha256").update(userId).digest("hex").slice(0, 16)

/**
 * Issues a Liveblocks access token for exactly one room, after checking project
 * access in our database. Nothing is persisted on the Liveblocks side, so removing
 * a collaborator revokes their access as soon as their current token expires.
 *
 * The public demo room is the one exception: anyone may view it, read-only, and
 * everyone in it (members included) appears anonymously.
 */
export async function POST(request: Request) {
  const body = await parseBody(request, bodySchema)
  if (!body.ok) return body.response
  const { room } = body.data

  const identity = await getCurrentProjectIdentity()
  const isMember = identity.userId ? await userHasProjectAccess(room, identity) : false
  const isDemo = isDemoRoom(room)

  if (!isMember) {
    if (isDemo) return demoViewerToken(room)
    return identity.userId ? apiError(403, "Forbidden") : apiError(401, "Unauthorized")
  }

  const userId = identity.userId!
  const lb = getLiveblocks()
  const session = isDemo
    ? lb.prepareSession(`demo-member-${pseudonym(userId)}`, {
        userInfo: { name: "Project owner", avatar: "", color: getUserColor(userId) },
      })
    : await memberSession(userId)
  session.allow(room, session.FULL_ACCESS)

  const { status, body: token } = await session.authorize()
  return new Response(token, { status })
}

async function memberSession(userId: string) {
  // Private rooms: collaborators already see each other's names and emails in the share dialog.
  const user = await currentUser()
  return getLiveblocks().prepareSession(userId, {
    userInfo: {
      name: user?.fullName ?? user?.primaryEmailAddress?.emailAddress ?? "Anonymous",
      avatar: user?.imageUrl ?? "",
      color: getUserColor(userId),
    },
  })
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
