import { auth } from "@clerk/nextjs/server"
import { del } from "@vercel/blob"
import { getLiveblocks } from "@/lib/liveblocks"
import { prisma } from "@/lib/prisma"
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

  const body: unknown = await request.json().catch(() => ({}))
  const name =
    typeof body === "object" && body !== null && "name" in body && typeof (body as { name: unknown }).name === "string"
      ? (body as { name: string }).name.trim()
      : undefined

  if (!name) return Response.json({ error: "name is required" }, { status: 400 })

  const updated = await prisma.project.update({
    where: { id: projectId },
    data: { name },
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

  // The project row is the source of truth and is gone; clean up everything that
  // referenced it. Failures are logged rather than surfaced, since IDs are never reused.
  const cleanup = await Promise.allSettled([
    getLiveblocks().deleteRoom(projectId),
    blobUrls.length ? del(blobUrls) : Promise.resolve(),
    prisma.taskRun.deleteMany({ where: { projectId } }),
  ])
  for (const result of cleanup) {
    if (result.status === "rejected") {
      console.error(`[projects DELETE] cleanup failed for ${projectId}:`, result.reason)
    }
  }

  return new Response(null, { status: 204 })
}
