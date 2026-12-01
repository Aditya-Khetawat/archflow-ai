import { auth } from "@clerk/nextjs/server"
import { z } from "zod"
import { apiError, parseBody } from "@/lib/api"
import { getProjectShareDetails, normalizeCollaboratorEmail } from "@/lib/project-collaborators"
import { getCurrentProjectIdentity } from "@/lib/project-access"
import { prisma } from "@/lib/prisma"

type Ctx = { params: Promise<{ projectId: string }> }

const email = z
  .string({ invalid_type_error: "A valid email is required" })
  .transform(normalizeCollaboratorEmail)
  .pipe(z.string().email("A valid email is required"))
const role = z.enum(["editor", "viewer"], { errorMap: () => ({ message: "Role must be editor or viewer" }) })
const toDbRole = (r: "editor" | "viewer") => (r === "viewer" ? "VIEWER" : "EDITOR")

const emailSchema = z.object({ email })
const inviteSchema = z.object({ email, role: role.default("editor") })
const roleSchema = z.object({ email, role })

/** Only the project owner may change who has access. */
async function requireOwner(ctx: Ctx) {
  const { userId } = await auth()
  if (!userId) return { ok: false as const, response: apiError(401, "Unauthorized") }

  const { projectId } = await ctx.params
  const project = await prisma.project.findUnique({ where: { id: projectId }, select: { id: true, ownerId: true } })
  if (!project) return { ok: false as const, response: apiError(404, "Not found") }
  if (project.ownerId !== userId) return { ok: false as const, response: apiError(403, "Forbidden") }
  return { ok: true as const, projectId }
}

export async function GET(_request: Request, ctx: Ctx) {
  const identity = await getCurrentProjectIdentity()
  if (!identity.userId) return apiError(401, "Unauthorized")

  const { projectId } = await ctx.params
  const share = await getProjectShareDetails(projectId, identity)
  if (!share) return apiError(404, "Not found")

  return Response.json({ share })
}

export async function POST(request: Request, ctx: Ctx) {
  const owner = await requireOwner(ctx)
  if (!owner.ok) return owner.response

  const body = await parseBody(request, inviteSchema)
  if (!body.ok) return body.response
  const { email } = body.data

  const identity = await getCurrentProjectIdentity()
  if (identity.primaryEmailAddress && email === identity.primaryEmailAddress) {
    return apiError(400, "The project owner already has access")
  }

  const key = { projectId_email: { projectId: owner.projectId, email } }
  if (await prisma.projectCollaborator.findUnique({ where: key })) {
    return apiError(409, "That collaborator already has access")
  }

  await prisma.projectCollaborator.create({ data: { projectId: owner.projectId, email, role: toDbRole(body.data.role) } })
  return Response.json({ ok: true }, { status: 201 })
}

/** Changes a collaborator between editor and viewer. */
export async function PATCH(request: Request, ctx: Ctx) {
  const owner = await requireOwner(ctx)
  if (!owner.ok) return owner.response

  const body = await parseBody(request, roleSchema)
  if (!body.ok) return body.response

  const key = { projectId_email: { projectId: owner.projectId, email: body.data.email } }
  if (!(await prisma.projectCollaborator.findUnique({ where: key }))) return apiError(404, "Not found")

  await prisma.projectCollaborator.update({ where: key, data: { role: toDbRole(body.data.role) } })
  return Response.json({ ok: true })
}

export async function DELETE(request: Request, ctx: Ctx) {
  const owner = await requireOwner(ctx)
  if (!owner.ok) return owner.response

  const body = await parseBody(request, emailSchema)
  if (!body.ok) return body.response

  const key = { projectId_email: { projectId: owner.projectId, email: body.data.email } }
  if (!(await prisma.projectCollaborator.findUnique({ where: key }))) return apiError(404, "Not found")

  await prisma.projectCollaborator.delete({ where: key })
  return new Response(null, { status: 204 })
}
