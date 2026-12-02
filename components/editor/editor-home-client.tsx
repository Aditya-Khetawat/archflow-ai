"use client"

import { useState } from "react"
import { Plus } from "lucide-react"
import { EditorNavbar } from "@/components/editor/editor-navbar"
import { ProjectSidebar } from "@/components/editor/project-sidebar"
import { ProjectDialogs } from "@/components/editor/project-dialogs"
import { Button } from "@/components/ui/button"
import { useProjectActions, type ProjectRow } from "@/hooks/use-project-actions"
import { BrandGlyph } from "@/components/brand-mark"
import styles from "@/components/landing/landing.module.css"

interface EditorHomeClientProps {
  ownedProjects: ProjectRow[]
  sharedProjects: ProjectRow[]
}

export function EditorHomeClient({ ownedProjects, sharedProjects }: EditorHomeClientProps) {
  const [sidebarOpen, setSidebarOpen] = useState(false)
  const actions = useProjectActions()

  return (
    <div className="flex flex-col h-screen bg-bg-base">
      <EditorNavbar
        isOpen={sidebarOpen}
        onToggle={() => setSidebarOpen((prev) => !prev)}
      />
      <ProjectSidebar
        isOpen={sidebarOpen}
        onClose={() => setSidebarOpen(false)}
        ownedProjects={ownedProjects}
        sharedProjects={sharedProjects}
        onNewProject={actions.openCreate}
        onRename={actions.openRename}
        onDelete={actions.openDelete}
      />
      <main className={`flex flex-1 items-center justify-center overflow-hidden ${styles.matLit}`}>
        <div className="flex max-w-md flex-col items-center gap-6 px-4 text-center">
          <BrandGlyph className="h-14 w-14" />
          <div className="flex flex-col gap-2">
            <h1 className="font-display text-2xl font-semibold text-text-primary">An empty baseboard</h1>
            <p className="text-sm leading-relaxed text-text-muted">
              Start a project and describe the system to the AI architect, or open one of your boards from the
              projects panel.
            </p>
          </div>
          <Button onClick={actions.openCreate} size="lg" className="gap-2">
            <Plus className="h-4 w-4" />
            New Project
          </Button>
        </div>
      </main>
      <ProjectDialogs {...actions} />
    </div>
  )
}
