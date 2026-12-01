import type { Metadata } from "next"
import { redirect } from "next/navigation"
import { AccessDenied } from "@/components/editor/access-denied"
import { EditorWorkspaceClient } from "@/components/editor/editor-workspace-client"
import { getProjectsForUser } from "@/lib/projects"
import {
  getAccessibleProject,
  getCurrentProjectIdentity,
} from "@/lib/project-access"

/** The tab shows the project name; nothing is revealed without access. */
export async function generateMetadata(props: PageProps<"/editor/[roomId]">): Promise<Metadata> {
  const identity = await getCurrentProjectIdentity()
  const { roomId } = await props.params
  const project = identity.userId ? await getAccessibleProject(roomId, identity) : null
  return { title: project?.name ?? "Workspace" }
}

export default async function EditorWorkspacePage(
  props: PageProps<"/editor/[roomId]">
) {
  const identity = await getCurrentProjectIdentity()

  if (!identity.userId) redirect("/sign-in")

  const { roomId } = await props.params
  // Independent queries: run them together instead of one after the other.
  const [project, { owned, shared }] = await Promise.all([
    getAccessibleProject(roomId, identity),
    getProjectsForUser(identity.userId, identity.primaryEmailAddress ?? ""),
  ])

  if (!project) {
    return <AccessDenied />
  }

  return (
    <EditorWorkspaceClient
      currentProject={{ id: project.id, name: project.name }}
      ownedProjects={owned.map((item) => ({ id: item.id, name: item.name }))}
      sharedProjects={shared.map((item) => ({ id: item.id, name: item.name }))}
      roomId={roomId}
      role={project.role}
    />
  )
}
