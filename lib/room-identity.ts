import { createHash } from "node:crypto"
import { currentUser } from "@clerk/nextjs/server"
import { isDemoRoom } from "@/lib/demo"

export interface RoomParticipant {
  /** Liveblocks user ID; also stamped on messages so clients can tell their own. */
  id: string
  name: string
  avatar: string
}

/** Stable, non-reversible ID for the public demo room, so Clerk user IDs never reach visitors. */
function pseudonym(userId: string) {
  return createHash("sha256").update(userId).digest("hex").slice(0, 16)
}

/**
 * How a project member appears to others in a room. In private rooms collaborators
 * already see each other's names and emails (share dialog); in the public demo room
 * members are anonymous.
 */
export async function roomParticipant(userId: string, room: string): Promise<RoomParticipant> {
  if (isDemoRoom(room)) {
    return { id: `demo-member-${pseudonym(userId)}`, name: "Project owner", avatar: "" }
  }
  const user = await currentUser()
  return {
    id: userId,
    name: user?.fullName ?? user?.primaryEmailAddress?.emailAddress ?? "Anonymous",
    avatar: user?.imageUrl ?? "",
  }
}
