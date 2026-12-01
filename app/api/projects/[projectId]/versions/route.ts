import { z } from "zod"
import { parseBody } from "@/lib/api"
import { createVersion, listVersions, readRoomFlow } from "@/lib/canvas-versions"
import { versionAccess, versionAuthor, versionErrorResponse } from "@/lib/version-access"

type Ctx = { params: Promise<{ projectId: string }> }

const saveSchema = z
  .object({
    // "ai": saved by the browser just before it applies an AI proposal; the label is the prompt.
    kind: z.enum(["manual", "ai"]).default("manual"),
    label: z.string().trim().min(1, "Version name can't be empty").max(120, "Version name must be 120 characters or fewer").optional(),
  })
  .refine((b) => b.kind === "ai" || (b.label ?? "").length <= 80, { message: "Version name must be 80 characters or fewer" })

export async function GET(_request: Request, ctx: Ctx) {
  const { projectId } = await ctx.params
  const access = await versionAccess(projectId)
  if (!access.ok) return access.response
  return Response.json({ versions: await listVersions(projectId) })
}

/** Saves a named version of the room's current canvas (read server-side, never from the client). */
export async function POST(request: Request, ctx: Ctx) {
  const { projectId } = await ctx.params
  const access = await versionAccess(projectId, { write: true })
  if (!access.ok) return access.response
  const body = await parseBody(request, saveSchema)
  if (!body.ok) return body.response

  try {
    const [author, flow] = await Promise.all([versionAuthor(access.userId), readRoomFlow(projectId)])
    const version = await createVersion({
      projectId,
      kind: body.data.kind === "ai" ? "AI" : "MANUAL",
      label: body.data.label ?? null,
      author,
      flow,
    })
    return Response.json({ version }, { status: 201 })
  } catch (err) {
    return versionErrorResponse(err, "versions.save_failed", { projectId }, "Couldn't save the version")
  }
}
