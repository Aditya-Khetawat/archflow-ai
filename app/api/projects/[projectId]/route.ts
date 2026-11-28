import { auth } from "@clerk/nextjs/server"
import { del } from "@vercel/blob"
import { getLiveblocks } from "@/lib/liveblocks"
import { prisma } from "@/lib/prisma"
import { logger } from "@/lib/logger"
import { parseBody } from "@/lib/api"
import { z } from "zod"

const renameSchema = z.object({
  name: z.string().trim().min(1, "name is required").max(100, "Name must be 100 characters or fewer"),
})
import type { NextRequest } from "next/server"

export async function PATCH(
  request: NextRequest,
  ctx: RouteContext<"/api/projects/[projectId]">
) {
  const { userId } = await auth()
  if (!userId) return Response.json({ error: "Unauthorized" }, { status: 401 })

  const { projectId } = await ctx.params

  const project = await prisma.project.findUnique({ where: { id: projectId } })
  if (!project) return Response.json({ error: "Not found" }, { status: 404 })
  if (project.ownerId !== userId) return Response.json({ error: "Forbidden" }, { status: 403 })

  const body = await parseBody(request, renameSchema)
  if (!body.ok) return body.response

  const updated = await prisma.project.update({
    where: { id: projectId },
    data: { name: body.data.name },
  })

  return Response.json({ project: updated })
}

export async function DELETE(
  _request: NextRequest,
  ctx: RouteContext<"/api/projects/[projectId]">
) {
  const { userId } = await auth()
  if (!userId) return Response.json({ error: "Unauthorized" }, { status: 401 })

  const { projectId } = await ctx.params

  const project = await prisma.project.findUnique({ where: { id: projectId } })
  if (!project) return Response.json({ error: "Not found" }, { status: 404 })
  if (project.ownerId !== userId) return Response.json({ error: "Forbidden" }, { status: 403 })

  // Collect file URLs before the cascade removes the spec rows.
  const specs = await prisma.projectSpec.findMany({
    where: { projectId },
    select: { filePath: true },
  })
  const blobUrls = [project.canvasBlobUrl, ...specs.map((s) => s.filePath)].filter(
    (url): url is string => Boolean(url)
  )

  await prisma.project.delete({ where: { id: projectId } })

  // The project row is gone (task runs, specs and collaborators cascade in the database).
  // Clean up external copies too; failures are logged, since IDs are never reused.
  const cleanup = await Promise.allSettled([
    getLiveblocks().deleteRoom(projectId),
    blobUrls.length ? del(blobUrls) : Promise.resolve(),
  ])
  for (const result of cleanup) {
    if (result.status === "rejected") {
      logger.warn("project.delete.cleanup_failed", { projectId, err: result.reason })
    }
  }

  return new Response(null, { status: 204 })
}
