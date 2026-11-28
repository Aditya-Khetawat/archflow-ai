import { describe, expect, it, vi } from "vitest"
import { GEMINI_FALLBACK_MODELS, withGeminiFallback } from "./gemini"

const httpError = (status: number, message = `HTTP ${status}`) => Object.assign(new Error(message), { status })

describe("withGeminiFallback", () => {
  it("returns the first model's result when it succeeds", async () => {
    const fn = vi.fn(async (model: string) => `ok:${model}`)
    await expect(withGeminiFallback(fn)).resolves.toBe(`ok:${GEMINI_FALLBACK_MODELS[0]}`)
    expect(fn).toHaveBeenCalledTimes(1)
  })

  it("falls back to the next model on a rate-limit error", async () => {
    const fn = vi
      .fn<(model: string) => Promise<string>>()
      .mockRejectedValueOnce(httpError(429))
      .mockImplementation(async (model) => `ok:${model}`)
    await expect(withGeminiFallback(fn)).resolves.toBe(`ok:${GEMINI_FALLBACK_MODELS[1]}`)
  })

  it("falls back on timeouts and 5xx errors", async () => {
    const fn = vi
      .fn<(model: string) => Promise<string>>()
      .mockRejectedValueOnce(Object.assign(new Error("aborted"), { name: "AbortError" }))
      .mockRejectedValueOnce(httpError(503))
      .mockImplementation(async (model) => `ok:${model}`)
    await expect(withGeminiFallback(fn)).resolves.toBe(`ok:${GEMINI_FALLBACK_MODELS[2]}`)
  })

  it("falls back when the AI SDK wraps an overloaded-model error in a RetryError", async () => {
    // Shape of the AI SDK's AI_RetryError after its own retries are exhausted.
    const retryError = Object.assign(
      new Error("Failed after 3 attempts. Last error: This model is currently experiencing high demand."),
      { name: "AI_RetryError", lastError: httpError(503, "This model is currently experiencing high demand.") }
    )
    const fn = vi
      .fn<(model: string) => Promise<string>>()
      .mockRejectedValueOnce(retryError)
      .mockImplementation(async (model) => `ok:${model}`)
    await expect(withGeminiFallback(fn)).resolves.toBe(`ok:${GEMINI_FALLBACK_MODELS[1]}`)
  })

  it("rethrows non-transient errors immediately without trying other models", async () => {
    const fn = vi.fn(async () => {
      throw httpError(400, "Invalid argument")
    })
    await expect(withGeminiFallback(fn)).rejects.toThrow("Invalid argument")
    expect(fn).toHaveBeenCalledTimes(1)
  })

  it("throws after every model has been rate limited", async () => {
    const fn = vi.fn(async () => {
      throw httpError(429)
    })
    await expect(withGeminiFallback(fn)).rejects.toThrow(/All models exhausted/)
    expect(fn).toHaveBeenCalledTimes(GEMINI_FALLBACK_MODELS.length)
  })
})
