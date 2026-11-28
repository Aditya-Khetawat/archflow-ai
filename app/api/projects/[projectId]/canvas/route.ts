import { get } from "@vercel/blob"
import { apiError } from "@/lib/api"
import { logger } from "@/lib/logger"
import { prisma } from "@/lib/prisma"
import { getCurrentProjectIdentity, userHasProjectAccess } from "@/lib/project-access"

/**
 * Read-only access to the Blob snapshot older projects were autosaved to.
 * The canvas now lives only in Liveblocks; this exists so an empty room can be
 * restored from its last snapshot once.
 */
export async function GET(
  _request: Request,
  ctx: { params: Promise<{ projectId: string }> }
) {
  const identity = await getCurrentProjectIdentity()
  if (!identity.userId) return apiError(401, "Unauthorized")

  const { projectId } = await ctx.params
  if (!(await userHasProjectAccess(projectId, identity))) return apiError(404, "Not found")

  try {
    const project = await prisma.project.findUnique({
      where: { id: projectId },
      select: { canvasBlobUrl: true },
    })
    if (!project?.canvasBlobUrl) return Response.json({ canvas: null })

    const result = await get(project.canvasBlobUrl, { access: "private" })
    if (!result || result.statusCode !== 200 || !result.stream) return Response.json({ canvas: null })

    const canvas: unknown = await new Response(result.stream).json()
    return Response.json({ canvas })
  } catch (err) {
    logger.error("canvas.legacy_snapshot_failed", { projectId, err })
    return apiError(500, "Failed to load the saved canvas")
  }
}
