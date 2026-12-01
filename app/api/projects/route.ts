import { auth } from "@clerk/nextjs/server"
import { z } from "zod"
import { prisma } from "@/lib/prisma"
import { apiError, parseBody } from "@/lib/api"
import { logger } from "@/lib/logger"
import { createProjectRoom } from "@/lib/room-storage"

const createSchema = z.object({
  name: z.string().trim().max(100, "Name must be 100 characters or fewer").optional(),
})

export async function GET() {
  const { userId } = await auth()
  if (!userId) return apiError(401, "Unauthorized")

  const projects = await prisma.project.findMany({
    where: { ownerId: userId },
    orderBy: { createdAt: "desc" },
  })

  return Response.json({ projects })
}

export async function POST(request: Request) {
  const { userId } = await auth()
  if (!userId) return apiError(401, "Unauthorized")

  const body = await parseBody(request, createSchema)
  if (!body.ok) return body.response

  // IDs are always generated server-side (cuid). Accepting client IDs let a new
  // project reuse a deleted project's ID and inherit its realtime room.
  const project = await prisma.project.create({
    data: { ownerId: userId, name: body.data.name || "Untitled Project" },
  })

  // Create the private room with its full storage now, so server-side writes (an AI run)
  // work before anyone opens the canvas. If this fails, the first visitor creates the room.
  await createProjectRoom(project.id).catch((err) =>
    logger.warn("project.room_create_failed", { projectId: project.id, err })
  )

  return Response.json({ project }, { status: 201 })
}
