import { prisma } from "@/lib/prisma"

/** AI runs (design + spec) a user may start per window. */
export const AI_RUNS_PER_WINDOW = 15
export const AI_WINDOW_MS = 10 * 60 * 1000

/**
 * Per-user limit on paid AI runs, counted from the TaskRun rows every run creates.
 * Returns a 429 response when the user is over the limit, otherwise null.
 */
export async function checkAiRateLimit(userId: string): Promise<Response | null> {
  const recent = await prisma.taskRun.count({
    where: { userId, createdAt: { gte: new Date(Date.now() - AI_WINDOW_MS) } },
  })
  if (recent < AI_RUNS_PER_WINDOW) return null

  return Response.json(
    { error: `You've reached the limit of ${AI_RUNS_PER_WINDOW} AI runs per 10 minutes. Please wait and try again.` },
    { status: 429, headers: { "Retry-After": String(AI_WINDOW_MS / 1000) } }
  )
}
