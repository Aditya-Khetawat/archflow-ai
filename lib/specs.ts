import { get } from "@vercel/blob"
import { prisma } from "@/lib/prisma"
import { getCurrentProjectIdentity, userHasProjectAccess } from "@/lib/project-access"
import { apiError } from "@/lib/api"

type SpecRow = { content: string | null; filePath: string | null }

/** Spec Markdown: stored in Postgres; older specs live in Vercel Blob. */
async function readSpecMarkdown(spec: SpecRow): Promise<string | null> {
  if (typeof spec.content === "string") return spec.content
  if (!spec.filePath) return null
  const result = await get(spec.filePath, { access: "private" })
  if (!result || result.statusCode !== 200 || !result.stream) return null
  return new Response(result.stream).text()
}

/** e.g. spec-2026-11-28-1405.md (UTC) */
export function specFilename(createdAt: Date) {
  const iso = createdAt.toISOString()
  return `spec-${iso.slice(0, 10)}-${iso.slice(11, 13)}${iso.slice(14, 16)}.md`
}

/** Loads a spec the current user may read, or returns an error response. */
export async function loadAccessibleSpec(projectId: string, specId: string) {
  const identity = await getCurrentProjectIdentity()
  if (!identity.userId) return { ok: false as const, response: apiError(401, "Unauthorized") }
  if (!(await userHasProjectAccess(projectId, identity))) {
    return { ok: false as const, response: apiError(404, "Not found") }
  }

  const spec = await prisma.projectSpec.findFirst({ where: { id: specId, projectId } })
  if (!spec) return { ok: false as const, response: apiError(404, "Not found") }

  const markdown = await readSpecMarkdown(spec)
  if (markdown === null) return { ok: false as const, response: apiError(404, "Spec file not found") }
  return { ok: true as const, markdown, filename: specFilename(spec.createdAt) }
}
