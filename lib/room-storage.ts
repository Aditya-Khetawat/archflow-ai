import type { PlainLsonObject } from "@liveblocks/node"
import { getLiveblocks } from "@/lib/liveblocks"

const emptyMap = () => ({ liveblocksType: "LiveMap" as const, data: {} })

/**
 * The full storage shape every room starts with (see liveblocks.config.ts), in
 * Liveblocks' plain-JSON format. Initialising it up front means server-side writes
 * only ever add to existing live maps; constructing LiveMap/LiveObject instances in
 * a Next.js route is unreliable (they can be serialised as plain objects).
 */
export function initialRoomStorage(): PlainLsonObject {
  return {
    liveblocksType: "LiveObject",
    data: {
      flow: { liveblocksType: "LiveObject", data: { nodes: emptyMap(), edges: emptyMap() } },
      chat: emptyMap(),
      architect: emptyMap(),
      snapshots: emptyMap(),
    },
  }
}

/** Creates a project's private room with its initial storage. */
export async function createProjectRoom(projectId: string) {
  const lb = getLiveblocks()
  await lb.createRoom(projectId, { defaultAccesses: [] })
  await lb.initializeStorageDocument(projectId, initialRoomStorage())
}
