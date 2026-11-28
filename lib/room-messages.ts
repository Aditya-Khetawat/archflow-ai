import { LiveMap } from "@liveblocks/client"
import { getLiveblocks } from "@/lib/liveblocks"

export const MESSAGE_CHANNELS = ["chat", "architect"] as const
export type MessageChannel = (typeof MESSAGE_CHANNELS)[number]

/** Older messages are dropped so room storage stays bounded. */
export const MAX_MESSAGES_PER_CHANNEL = 200

export type RoomMessage = {
  sender: string
  /** Liveblocks user ID of the author; the AI uses "archflow-ai". */
  senderId: string
  role: "user" | "assistant"
  content: string
  createdAt: number
}

type StorageNode = { get(key: string): unknown; set(key: string, value: unknown): void }

export function appendMessageToRoot(root: StorageNode, channel: MessageChannel, message: RoomMessage) {
  let messages = root.get(channel) as LiveMap<string, RoomMessage> | undefined
  if (!messages) {
    messages = new LiveMap<string, RoomMessage>()
    root.set(channel, messages)
  }
  messages.set(`${message.createdAt}-${Math.random().toString(36).slice(2, 8)}`, message)

  const overflow = messages.size - MAX_MESSAGES_PER_CHANNEL
  if (overflow > 0) {
    const oldest = [...messages.entries()].sort((a, b) => a[1].createdAt - b[1].createdAt).slice(0, overflow)
    for (const [key] of oldest) messages.delete(key)
  }
}

/** Server-side write (AI prompt and reply); never part of any client's undo history. */
export async function appendRoomMessage(roomId: string, channel: MessageChannel, message: RoomMessage) {
  await getLiveblocks().mutateStorage(roomId, ({ root }) => {
    appendMessageToRoot(root as unknown as StorageNode, channel, message)
  })
}
