import { createGoogleGenerativeAI } from "@ai-sdk/google"

const apiKey = process.env.GOOGLE_GENERATIVE_AI_API_KEY

if (!apiKey) {
  console.warn("[Gemini] GOOGLE_GENERATIVE_AI_API_KEY is not set; AI tasks will fail.")
}

export const google = createGoogleGenerativeAI({ apiKey: apiKey ?? "" })

const DEFAULT_MODELS = [
  "gemini-3.6-flash",
  "gemini-3.5-flash",
  "gemini-3.1-flash-lite",
  "gemini-3.5-flash-lite",
]

/**
 * Models tried in order. Override with GEMINI_MODELS="model-a,model-b" so a retired
 * model can be swapped without a code change.
 */
export const GEMINI_FALLBACK_MODELS: readonly string[] =
  process.env.GEMINI_MODELS?.split(",").map((m) => m.trim()).filter(Boolean) ?? DEFAULT_MODELS

type ErrorLike = { status?: number; statusCode?: number; name?: string; message?: string; lastError?: unknown }

function describeError(err: unknown) {
  const e = (typeof err === "object" && err !== null ? err : {}) as ErrorLike
  return {
    status: e.status ?? e.statusCode,
    name: e.name,
    message: (e.message ?? String(err)).toLowerCase(),
  }
}

/** Rate limits, quota, overload, 5xx and timeouts: another model may succeed. */
function isTransient(err: unknown): boolean {
  // The AI SDK retries internally, then wraps the final failure in AI_RetryError.
  const lastError = (err as ErrorLike | null)?.lastError
  if (lastError && isTransient(lastError)) return true

  const { status, name, message } = describeError(err)
  return (
    status === 429 ||
    status === 500 ||
    status === 503 ||
    name === "AbortError" ||
    ["rate limit", "quota", "fetch failed", "timeout", "aborted", "high demand", "overloaded", "unavailable"].some(
      (s) => message.includes(s)
    )
  )
}

/**
 * Per-model SDK retries. Kept low because withGeminiFallback already moves to the
 * next model; three retries against an overloaded model only add latency.
 */
export const GEMINI_MAX_RETRIES = 1

/**
 * Runs `fn` with each model in GEMINI_FALLBACK_MODELS until one succeeds.
 * Transient errors advance to the next model immediately; any other error is rethrown.
 */
export async function withGeminiFallback<T>(
  fn: (model: string) => Promise<T>,
  label = "gemini"
): Promise<T> {
  for (const [i, model] of GEMINI_FALLBACK_MODELS.entries()) {
    try {
      return await fn(model)
    } catch (err) {
      if (!isTransient(err)) throw err
      const next = GEMINI_FALLBACK_MODELS[i + 1]
      console.warn(
        `[Gemini:${label}] ${model} failed (${describeError(err).message.slice(0, 120)}); ` +
          (next ? `trying ${next}` : "no models left")
      )
    }
  }
  throw new Error(`[Gemini:${label}] All models exhausted (${GEMINI_FALLBACK_MODELS.join(" → ")}).`)
}
