import { cache } from "react"
import { auth, currentUser } from "@clerk/nextjs/server"
import { prisma } from "@/lib/prisma"

export interface ProjectIdentity {
  userId: string | null
  primaryEmailAddress: string | null
}

/** Cached per request, so pages and helpers can call it freely without repeating Clerk lookups. */
export const getCurrentProjectIdentity = cache(async (): Promise<ProjectIdentity> => {
  const { userId } = await auth()
  if (!userId) return { userId: null, primaryEmailAddress: null }

  const user = await currentUser()
  return {
    userId,
    primaryEmailAddress: user?.primaryEmailAddress?.emailAddress?.trim().toLowerCase() ?? null,
  }
})

export type ProjectRole = "owner" | "editor" | "viewer"

/**
 * The project if the user owns it or is a collaborator, with their role:
 * "owner", "editor" or "viewer". Null without access.
 */
export async function getAccessibleProject(projectId: string, identity: ProjectIdentity) {
  if (!identity.userId) return null

  const email = identity.primaryEmailAddress
  const project = await prisma.project.findFirst({
    where: {
      id: projectId,
      OR: email
        ? [
            { ownerId: identity.userId },
            { collaborators: { some: { email: { equals: email, mode: "insensitive" } } } },
          ]
        : [{ ownerId: identity.userId }],
    },
    include: {
      collaborators: {
        where: { email: { equals: email ?? "", mode: "insensitive" } },
        select: { role: true },
        take: 1,
      },
    },
  })
  if (!project) return null

  const { collaborators, ...rest } = project
  const role: ProjectRole =
    project.ownerId === identity.userId ? "owner" : collaborators[0]?.role === "VIEWER" ? "viewer" : "editor"
  return { ...rest, role }
}

/** Owners and editors may change the project; viewers only look. */
export function canEdit(project: { role?: ProjectRole }) {
  return project.role !== "viewer"
}

/** The error for a viewer trying to change something. */
export const VIEW_ONLY_MESSAGE = "You have view-only access to this project."

export async function userHasProjectAccess(
  projectId: string,
  identity: ProjectIdentity
) {
  const project = await getAccessibleProject(projectId, identity)
  return Boolean(project)
}
