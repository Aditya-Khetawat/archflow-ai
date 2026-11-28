import { beforeEach, describe, expect, it, vi } from "vitest"

const count = vi.hoisted(() => vi.fn())
vi.mock("@/lib/prisma", () => ({ prisma: { taskRun: { count } } }))

import { AI_RUNS_PER_WINDOW, AI_WINDOW_MS, checkAiRateLimit } from "./rate-limit"

describe("checkAiRateLimit", () => {
  beforeEach(() => count.mockReset())

  it("allows a user under the limit", async () => {
    count.mockResolvedValue(AI_RUNS_PER_WINDOW - 1)
    expect(await checkAiRateLimit("user_1")).toBeNull()
  })

  it("returns a 429 response once the user reaches the limit", async () => {
    count.mockResolvedValue(AI_RUNS_PER_WINDOW)
    const res = await checkAiRateLimit("user_1")
    expect(res?.status).toBe(429)
    expect(res?.headers.get("Retry-After")).toBe(String(AI_WINDOW_MS / 1000))
  })

  it("counts only this user's runs inside the window", async () => {
    count.mockResolvedValue(0)
    const before = Date.now()
    await checkAiRateLimit("user_1")
    const where = count.mock.calls[0][0].where
    expect(where.userId).toBe("user_1")
    expect(where.createdAt.gte.getTime()).toBeGreaterThanOrEqual(before - AI_WINDOW_MS)
  })
})
