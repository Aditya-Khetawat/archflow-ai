import { apiError } from "@/lib/api"
import { getVersion } from "@/lib/canvas-versions"
import { versionAccess } from "@/lib/version-access"

export async function GET(_request: Request, ctx: { params: Promise<{ projectId: string; versionId: string }> }) {
  const { projectId, versionId } = await ctx.params
  const access = await versionAccess(projectId)
  if (!access.ok) return access.response
  const version = await getVersion(projectId, versionId)
  if (!version) return apiError(404, "Not found")
  return Response.json({ version })
}
