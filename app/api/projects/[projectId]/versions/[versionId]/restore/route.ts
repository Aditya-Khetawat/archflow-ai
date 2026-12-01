import { apiError } from "@/lib/api"
import { createVersion, getVersion, readRoomFlow, type VersionKind } from "@/lib/canvas-versions"
import { versionAccess, versionAuthor, versionErrorResponse } from "@/lib/version-access"

const UNNAMED: Record<VersionKind, string> = {
  MANUAL: "a saved version",
  AUTO: "an autosave",
  AI: "a version from before an AI change",
  RESTORE: "a version from before a restore",
}

/**
 * Saves the current canvas as a "before restore" version and returns the target
 * canvas for the browser to apply (live structures are only built client-side).
 * If the current canvas can't be saved, nothing is returned and nothing is restored.
 */
export async function POST(_request: Request, ctx: { params: Promise<{ projectId: string; versionId: string }> }) {
  const { projectId, versionId } = await ctx.params
  const access = await versionAccess(projectId)
  if (!access.ok) return access.response
  const target = await getVersion(projectId, versionId)
  if (!target) return apiError(404, "Not found")

  try {
    const [author, flow] = await Promise.all([versionAuthor(access.userId), readRoomFlow(projectId)])
    await createVersion({
      projectId,
      kind: "RESTORE",
      label: `Before restoring ${target.label ?? UNNAMED[target.kind]}`.slice(0, 120),
      author,
      flow,
    })
  } catch (err) {
    return versionErrorResponse(
      err,
      "versions.restore_backup_failed",
      { projectId, versionId },
      "Couldn't save the current canvas, so nothing was restored"
    )
  }
  return Response.json({ data: target.data })
}
