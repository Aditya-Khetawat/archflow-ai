import { apiError } from "@/lib/api"
import { createVersion, getVersion, readRoomFlow, type VersionKind } from "@/lib/canvas-versions"
import { versionAccess, versionAuthor, versionErrorResponse } from "@/lib/version-access"

/** Names the backup by what is being restored, without nesting earlier backup names. */
function backupLabel(target: { kind: VersionKind; label: string | null }) {
  const what: Record<VersionKind, string> = {
    MANUAL: target.label ?? "a saved version",
    AUTO: "an autosave",
    AI: "the canvas from before an AI change",
    RESTORE: "an earlier backup",
  }
  return `Before restoring ${what[target.kind]}`.slice(0, 120)
}

/**
 * Saves the current canvas as a "before restore" version and returns the target
 * canvas for the browser to apply (live structures are only built client-side).
 * If the current canvas can't be saved, nothing is returned and nothing is restored.
 */
export async function POST(_request: Request, ctx: { params: Promise<{ projectId: string; versionId: string }> }) {
  const { projectId, versionId } = await ctx.params
  const access = await versionAccess(projectId, { write: true })
  if (!access.ok) return access.response
  const target = await getVersion(projectId, versionId)
  if (!target) return apiError(404, "Not found")

  try {
    const [author, flow] = await Promise.all([versionAuthor(access.userId), readRoomFlow(projectId)])
    await createVersion({
      projectId,
      kind: "RESTORE",
      label: backupLabel(target),
      author,
      flow,
      keepId: target.id,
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
