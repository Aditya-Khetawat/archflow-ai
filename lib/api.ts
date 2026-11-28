import type { z } from "zod"

export function apiError(status: number, error: string) {
  return Response.json({ error }, { status })
}

type ParseResult<T> = { ok: true; data: T } | { ok: false; response: Response }

/** Parses a JSON request body against a zod schema; never throws. */
export async function parseBody<S extends z.ZodTypeAny>(
  request: Request,
  schema: S
): Promise<ParseResult<z.infer<S>>> {
  const raw: unknown = await request.json().catch(() => undefined)
  const result = schema.safeParse(raw)
  if (!result.success) {
    const message = result.error.issues[0]?.message ?? "Invalid request body"
    return { ok: false, response: apiError(400, message) }
  }
  return { ok: true, data: result.data }
}
