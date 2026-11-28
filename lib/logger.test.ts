import { afterEach, describe, expect, it, vi } from "vitest"
import { logger } from "./logger"

const lastLine = (spy: ReturnType<typeof vi.spyOn>) => JSON.parse(spy.mock.calls.at(-1)![0] as string)

describe("logger", () => {
  afterEach(() => vi.restoreAllMocks())

  it("writes one JSON line with level, message, time and context", () => {
    const spy = vi.spyOn(console, "log").mockImplementation(() => {})
    logger.info("project created", { projectId: "p1" })
    expect(lastLine(spy)).toEqual({ level: "info", msg: "project created", time: expect.any(String), projectId: "p1" })
  })

  it("routes errors to stderr and serialises Error objects", () => {
    const spy = vi.spyOn(console, "error").mockImplementation(() => {})
    logger.error("trigger failed", { err: new TypeError("boom") })
    const line = lastLine(spy)
    expect(line.level).toBe("error")
    expect(line.err).toEqual(expect.objectContaining({ name: "TypeError", message: "boom" }))
    expect(line.err.stack).toContain("TypeError: boom")
  })

  it("never throws on unserialisable context", () => {
    const spy = vi.spyOn(console, "warn").mockImplementation(() => {})
    const circular: Record<string, unknown> = {}
    circular.self = circular
    expect(() => logger.warn("odd input", { circular })).not.toThrow()
    expect(lastLine(spy).msg).toBe("odd input")
  })
})
