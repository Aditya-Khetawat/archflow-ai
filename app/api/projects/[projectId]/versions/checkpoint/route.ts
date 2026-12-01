import { apiError } from "@/lib/api"
import { maybeCheckpoint } from "@/lib/canvas-versions"
import { logger } from "@/lib/logger"
import { versionAccess } from "@/lib/version-access"

/**
 * Editors call this while editing, and with ?final=1 (via sendBeacon) when leaving.
 * The server decides whether an autosave is due; the request carries no canvas data.
 */
export async function POST(request: Request, ctx: { params: Promise<{ projectId: string }> }) {
  const { projectId } = await ctx.params
  const access = await versionAccess(projectId, { write: true })
  if (!access.ok) return access.response
  try {
    const final = new URL(request.url).searchParams.get("final") === "1"
    return Response.json(await maybeCheckpoint(projectId, { final }))
  } catch (err) {
    logger.error("versions.checkpoint_failed", { projectId, err })
    return apiError(500, "Autosave failed")
  }
}
