"use client"

import { useState } from "react"
import { useRouter, usePathname } from "next/navigation"
import { toast } from "sonner"

export interface ProjectRow {
  id: string
  name: string
}

export type DialogType = "create" | "rename" | "delete" | null

async function errorMessage(res: Response, fallback: string) {
  const body = (await res.json().catch(() => ({}))) as { error?: string }
  return body.error ?? fallback
}

export function useProjectActions() {
  const router = useRouter()
  const pathname = usePathname()

  const [dialogType, setDialogType] = useState<DialogType>(null)
  const [activeProject, setActiveProject] = useState<ProjectRow | null>(null)
  const [name, setName] = useState("")
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const open = (type: DialogType, project: ProjectRow | null, initialName = "") => {
    setDialogType(type)
    setActiveProject(project)
    setName(initialName)
    setError(null)
  }

  const openCreate = () => open("create", null)
  const openRename = (project: ProjectRow) => open("rename", project, project.name)
  const openDelete = (project: ProjectRow) => open("delete", project)
  const close = () => open(null, null)

  const handleNameChange = (value: string) => {
    setName(value)
    setError(null)
  }

  const submit = async () => {
    if (!name.trim() && dialogType !== "delete") return
    setLoading(true)
    setError(null)

    try {
      if (dialogType === "create") {
        const res = await fetch("/api/projects", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ name: name.trim() }),
        })
        if (!res.ok) return setError(await errorMessage(res, "Couldn't create the project."))
        const { project } = (await res.json()) as { project: { id: string } }
        router.push(`/editor/${project.id}`)
      } else if (dialogType === "rename" && activeProject) {
        const res = await fetch(`/api/projects/${activeProject.id}`, {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ name: name.trim() }),
        })
        if (!res.ok) return setError(await errorMessage(res, "Couldn't rename the project."))
        toast.success("Project renamed")
        close()
        router.refresh()
      } else if (dialogType === "delete" && activeProject) {
        const res = await fetch(`/api/projects/${activeProject.id}`, { method: "DELETE" })
        if (!res.ok) return setError(await errorMessage(res, "Couldn't delete the project."))
        const isActive = pathname === `/editor/${activeProject.id}`
        toast.success(`Deleted ${activeProject.name}`)
        close()
        if (isActive) router.push("/editor")
        else router.refresh()
      }
    } catch {
      setError("Network error. Please try again.")
    } finally {
      setLoading(false)
    }
  }

  return {
    dialogType,
    activeProject,
    name,
    loading,
    error,
    openCreate,
    openRename,
    openDelete,
    close,
    handleNameChange,
    submit,
  }
}
