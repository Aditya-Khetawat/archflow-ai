import { apiError } from "@/lib/api"
import { maybeCheckpoint } from "@/lib/canvas-versions"
import { logger } from "@/lib/logger"
import { versionAccess } from "@/lib/version-access"

/**
 * Editors call this while editing (and via sendBeacon when leaving). The server
 * decides whether an autosave is due; the request carries no canvas data.
 */
export async function POST(_request: Request, ctx: { params: Promise<{ projectId: string }> }) {
  const { projectId } = await ctx.params
  const access = await versionAccess(projectId)
  if (!access.ok) return access.response
  try {
    return Response.json(await maybeCheckpoint(projectId))
  } catch (err) {
    logger.error("versions.checkpoint_failed", { projectId, err })
    return apiError(500, "Autosave failed")
  }
}
