import { prisma } from "@/lib/prisma"

export async function getProjectsForUser(userId: string, email: string) {
  const normalizedEmail = email.trim().toLowerCase()

  const [owned, collaborations] = await Promise.all([
    prisma.project.findMany({
      where: { ownerId: userId },
      orderBy: { createdAt: "desc" },
    }),
    prisma.projectCollaborator.findMany({
      where: { email: normalizedEmail },
      include: { project: true },
      orderBy: { createdAt: "desc" },
    }),
  ])

  return {
    owned,
    // Prisma loads the related projects in a second query, so a project deleted in
    // between comes back as null even though the relation is required.
    shared: collaborations.flatMap((c) => (c.project ? [c.project] : [])),
  }
}
