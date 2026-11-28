import { beforeEach, describe, expect, it, vi } from "vitest"

const db = vi.hoisted(() => ({
  count: vi.fn(),
  create: vi.fn(),
  update: vi.fn(),
  delete: vi.fn(),
  executeRaw: vi.fn(),
  inTransaction: { current: false },
}))

vi.mock("@/lib/prisma", () => {
  const tx = {
    $executeRaw: (...args: unknown[]) => {
      if (!db.inTransaction.current) throw new Error("lock taken outside a transaction")
      return db.executeRaw(...args)
    },
    taskRun: { count: db.count, create: db.create },
  }
  return {
    prisma: {
      $transaction: async (fn: (t: typeof tx) => Promise<unknown>) => {
        db.inTransaction.current = true
        try {
          return await fn(tx)
        } finally {
          db.inTransaction.current = false
        }
      },
      taskRun: { update: db.update, delete: db.delete },
    },
  }
})

import { AI_RUNS_PER_WINDOW, AI_WINDOW_MS, confirmAiRun, releaseAiRun, reserveAiRun } from "./rate-limit"

describe("reserveAiRun", () => {
  beforeEach(() => {
    db.create.mockResolvedValue({ id: "reservation_1" })
    db.executeRaw.mockResolvedValue(1)
  })

  it("reserves a slot for a user under the limit", async () => {
    db.count.mockResolvedValue(AI_RUNS_PER_WINDOW - 1)
    const result = await reserveAiRun("user_1", "p1")
    expect(result).toEqual({ ok: true, reservationId: "reservation_1" })
    expect(db.create).toHaveBeenCalledWith({
      data: { runId: expect.stringMatching(/^pending_/), projectId: "p1", userId: "user_1" },
      select: { id: true },
    })
  })

  it("returns 429 and reserves nothing once the user reaches the limit", async () => {
    db.count.mockResolvedValue(AI_RUNS_PER_WINDOW)
    const result = await reserveAiRun("user_1", "p1")
    expect(result.ok).toBe(false)
    if (!result.ok) {
      expect(result.response.status).toBe(429)
      expect(result.response.headers.get("Retry-After")).toBe(String(AI_WINDOW_MS / 1000))
    }
    expect(db.create).not.toHaveBeenCalled()
  })

  it("serializes concurrent requests per user with an advisory lock before counting", async () => {
    const order: string[] = []
    db.executeRaw.mockImplementation(async () => order.push("lock"))
    db.count.mockImplementation(async () => {
      order.push("count")
      return 0
    })
    await reserveAiRun("user_1", "p1")
    expect(order).toEqual(["lock", "count"])
    expect(db.count.mock.calls[0][0].where.userId).toBe("user_1")
  })
})

describe("confirmAiRun / releaseAiRun", () => {
  it("attaches the real run id to the reservation", async () => {
    await confirmAiRun("reservation_1", "run_abc")
    expect(db.update).toHaveBeenCalledWith({ where: { id: "reservation_1" }, data: { runId: "run_abc" } })
  })

  it("frees the slot when the run could not be started", async () => {
    await releaseAiRun("reservation_1")
    expect(db.delete).toHaveBeenCalledWith({ where: { id: "reservation_1" } })
  })
})
