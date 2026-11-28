import { prisma } from "@/lib/prisma"

/** AI runs (design + spec) a user may start per window. */
export const AI_RUNS_PER_WINDOW = 15
export const AI_WINDOW_MS = 10 * 60 * 1000

type Reservation = { ok: true; reservationId: string } | { ok: false; response: Response }

/**
 * Atomically checks the per-user AI limit and reserves a slot.
 *
 * A transaction-scoped advisory lock serializes concurrent requests from the same
 * user, and the pending TaskRun row counts toward the limit immediately, so a burst
 * of parallel requests can't all pass the check. Call confirmAiRun() once the run
 * starts, or releaseAiRun() if it fails to start.
 */
export async function reserveAiRun(userId: string, projectId: string): Promise<Reservation> {
  return prisma.$transaction(async (tx) => {
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${`ai-runs:${userId}`}))`
    const recent = await tx.taskRun.count({
      where: { userId, createdAt: { gte: new Date(Date.now() - AI_WINDOW_MS) } },
    })
    if (recent >= AI_RUNS_PER_WINDOW) {
      return {
        ok: false as const,
        response: Response.json(
          { error: `You've reached the limit of ${AI_RUNS_PER_WINDOW} AI runs per 10 minutes. Please wait and try again.` },
          { status: 429, headers: { "Retry-After": String(AI_WINDOW_MS / 1000) } }
        ),
      }
    }
    const row = await tx.taskRun.create({
      data: { runId: `pending_${crypto.randomUUID()}`, projectId, userId },
      select: { id: true },
    })
    return { ok: true as const, reservationId: row.id }
  })
}

export async function confirmAiRun(reservationId: string, runId: string) {
  await prisma.taskRun.update({ where: { id: reservationId }, data: { runId } })
}

export async function releaseAiRun(reservationId: string) {
  await prisma.taskRun.delete({ where: { id: reservationId } })
}
