import { get } from "@vercel/blob"
import { prisma } from "@/lib/prisma"
import { getAccessibleProject, getCurrentProjectIdentity } from "@/lib/project-access"
import { fileSlug } from "@/lib/diagram-io/slug"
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

export const DEFAULT_SPEC_TITLE = "Technical spec"

/** A spec's display title: its first top-level heading, without Markdown formatting. */
export function specTitle(markdown: string | null): string {
  const heading = markdown ? /^#\s+(.+)$/m.exec(markdown)?.[1] : undefined
  const title = heading?.replace(/[*_`~]/g, "").replace(/\s+/g, " ").trim()
  if (!title) return DEFAULT_SPEC_TITLE
  return title.length > 80 ? `${title.slice(0, 79).trimEnd()}…` : title
}

/** e.g. url-shortener-spec-2026-11-28-1405.md (UTC) */
export function specFilename(createdAt: Date, projectName = "") {
  const iso = createdAt.toISOString()
  const slug = fileSlug(projectName)
  const prefix = slug === "diagram" ? "" : `${slug}-`
  return `${prefix}spec-${iso.slice(0, 10)}-${iso.slice(11, 13)}${iso.slice(14, 16)}.md`
}

/** Loads a spec the current user may read, or returns an error response. */
export async function loadAccessibleSpec(projectId: string, specId: string) {
  const identity = await getCurrentProjectIdentity()
  if (!identity.userId) return { ok: false as const, response: apiError(401, "Unauthorized") }
  const project = await getAccessibleProject(projectId, identity)
  if (!project) return { ok: false as const, response: apiError(404, "Not found") }

  const spec = await prisma.projectSpec.findFirst({ where: { id: specId, projectId } })
  if (!spec) return { ok: false as const, response: apiError(404, "Not found") }

  const markdown = await readSpecMarkdown(spec)
  if (markdown === null) return { ok: false as const, response: apiError(404, "Spec file not found") }
  return { ok: true as const, markdown, filename: specFilename(spec.createdAt, project.name) }
}
