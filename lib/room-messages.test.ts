import { describe, expect, it } from "vitest"
import { LiveMap, LiveObject, type LsonObject } from "@liveblocks/client"
import { MAX_MESSAGES_PER_CHANNEL, appendMessageToRoot } from "./room-messages"

const msg = (content: string, createdAt: number) => ({
  sender: "Ana",
  senderId: "user_ana",
  role: "user" as const,
  content,
  createdAt,
})

describe("appendMessageToRoot", () => {
  it("creates the channel if the room predates it", () => {
    const root = new LiveObject<LsonObject>({})
    appendMessageToRoot(root, "architect", msg("hello", 1))
    const channel = root.get("architect") as LiveMap<string, { content: string }>
    expect([...channel.values()].map((m) => m.content)).toEqual(["hello"])
  })

  it(`keeps only the newest ${MAX_MESSAGES_PER_CHANNEL} messages per channel`, () => {
    const root = new LiveObject<LsonObject>({ chat: new LiveMap() })
    for (let i = 0; i < MAX_MESSAGES_PER_CHANNEL + 5; i++) appendMessageToRoot(root, "chat", msg(`m${i}`, i))
    const channel = root.get("chat") as LiveMap<string, { content: string; createdAt: number }>
    expect(channel.size).toBe(MAX_MESSAGES_PER_CHANNEL)
    expect(Math.min(...[...channel.values()].map((m) => m.createdAt))).toBe(5)
  })
})
