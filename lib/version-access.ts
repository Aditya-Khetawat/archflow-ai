import { currentUser } from "@clerk/nextjs/server"
import { apiError } from "@/lib/api"
import { VersionError, type VersionAuthor } from "@/lib/canvas-versions"
import { logger } from "@/lib/logger"
import { canEdit, getAccessibleProject, getCurrentProjectIdentity, VIEW_ONLY_MESSAGE } from "@/lib/project-access"

type Access = { ok: true; userId: string } | { ok: false; response: Response }

/**
 * Version routes are for project members only: 401 signed out, 404 otherwise.
 * Routes that write (save, autosave, restore) pass `write` and refuse viewers with 403.
 */
export async function versionAccess(projectId: string, { write = false } = {}): Promise<Access> {
  const identity = await getCurrentProjectIdentity()
  if (!identity.userId) return { ok: false, response: apiError(401, "Unauthorized") }
  const project = await getAccessibleProject(projectId, identity)
  if (!project) return { ok: false, response: apiError(404, "Not found") }
  if (write && !canEdit(project)) return { ok: false, response: apiError(403, VIEW_ONLY_MESSAGE) }
  return { ok: true, userId: identity.userId }
}

/** The signed-in user as recorded on a version (same name the room shows). */
export async function versionAuthor(userId: string): Promise<VersionAuthor> {
  const user = await currentUser()
  return { id: userId, name: user?.fullName ?? user?.primaryEmailAddress?.emailAddress ?? "Anonymous" }
}

/** Maps version limits to their status; anything else is logged and becomes a 500. */
export function versionErrorResponse(err: unknown, event: string, context: Record<string, unknown>, fallback: string) {
  if (err instanceof VersionError) return apiError(err.status, err.message)
  logger.error(event, { ...context, err })
  return apiError(500, fallback)
}
