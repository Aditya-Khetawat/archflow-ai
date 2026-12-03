"use client"

import { LiveObject, LiveMap } from "@liveblocks/client"
import { LiveblocksProvider, RoomProvider } from "@liveblocks/react"
import { useState } from "react"
import { EditorNavbar } from "@/components/editor/editor-navbar"
import { ProjectDialogs } from "@/components/editor/project-dialogs"
import { ProjectShareDialog } from "@/components/editor/project-share-dialog"
import { StarterTemplatesModal } from "@/components/editor/starter-templates-modal"
import { ProjectSidebar } from "@/components/editor/project-sidebar"
import { AiSidebar } from "@/components/editor/ai-sidebar"
import { HistoryPanel } from "@/components/editor/history-panel"
import { ExportMenu } from "@/components/editor/export-menu"
import { CanvasRoom } from "@/components/editor/canvas/canvas-room"
import { SyncStatus } from "@/components/editor/sync-status"
import { useProjectActions, type ProjectRow } from "@/hooks/use-project-actions"
import type { CanvasTemplate } from "@/components/editor/starter-templates"
import { ViewOnlyContext } from "@/components/editor/view-only"
import { useIsMobile, useIsWide } from "@/hooks/use-is-mobile"
import type { ProjectRole } from "@/lib/project-access"

interface EditorWorkspaceClientProps {
  currentProject: ProjectRow
  ownedProjects: ProjectRow[]
  sharedProjects: ProjectRow[]
  roomId: string
  role: ProjectRole
}

export function EditorWorkspaceClient({
  currentProject,
  ownedProjects,
  sharedProjects,
  roomId,
  role,
}: EditorWorkspaceClientProps) {
  const viewOnly = role === "viewer"
  const isMobile = useIsMobile()
  // Until someone toggles them, the projects and AI panels start open on desktop and
  // closed on phones, where they would cover the canvas.
  const [sidebarChoice, setSidebarOpen] = useState<boolean | null>(null)
  const [aiChoice, setAiSidebarOpen] = useState<boolean | null>(null)
  // On tablets both panels would leave ~120px of canvas, so the projects panel starts closed below lg.
  const isWide = useIsWide()
  const sidebarOpen = sidebarChoice ?? isWide
  const aiSidebarOpen = aiChoice ?? !isMobile
  const [shareDialogOpen, setShareDialogOpen] = useState(false)
  const [templatesOpen, setTemplatesOpen] = useState(false)
  const [historyOpen, setHistoryOpen] = useState(false)
  const [fitRequest, setFitRequest] = useState(0)
  const [pendingTemplate, setPendingTemplate] = useState<CanvasTemplate | null>(null)
  const actions = useProjectActions()


  return (
    <LiveblocksProvider preventUnsavedChanges authEndpoint={async (room) => {
        const res = await fetch("/api/liveblocks-auth", {
          method: "POST",
          credentials: "include",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ room }),
        });
        return res.json();
      }}>
      <RoomProvider
        id={roomId}
        initialPresence={{ cursor: null, thinking: false }}
        initialStorage={new LiveObject({
          flow: new LiveObject({ nodes: new LiveMap(), edges: new LiveMap() }),
          chat: new LiveMap(),
          architect: new LiveMap(),
          snapshots: new LiveMap(),
        })}
      >
        <ViewOnlyContext.Provider value={viewOnly}>
        <div className="flex h-screen flex-col bg-bg-base">
          <EditorNavbar
            isOpen={sidebarOpen}
            onToggle={() => setSidebarOpen(!sidebarOpen)}
            projectName={currentProject.name}
            isAiSidebarOpen={aiSidebarOpen}
            onToggleAiSidebar={() => {
              setAiSidebarOpen(!aiSidebarOpen)
              setHistoryOpen(false)
            }}
            isHistoryOpen={historyOpen}
            onToggleHistory={() => {
              setHistoryOpen((prev) => !prev)
              setAiSidebarOpen(false)
            }}
            onOpenShareDialog={() => setShareDialogOpen(true)}
            onOpenTemplates={viewOnly ? undefined : () => setTemplatesOpen(true)}
            status={
              <>
                {viewOnly ? (
                  <span className="rounded-full border border-border-default px-2.5 py-1 text-xs text-text-muted">View only</span>
                ) : null}
                <SyncStatus />
              </>
            }
            exportMenu={<ExportMenu projectName={currentProject.name} />}
          />

          <main className="relative min-h-0 flex-1 overflow-hidden">
            <CanvasRoom
              projectId={currentProject.id}
              pendingTemplate={pendingTemplate}
              onTemplateImported={() => setPendingTemplate(null)}
              insets={{ left: !isMobile && sidebarOpen ? 300 : 0, right: !isMobile && (aiSidebarOpen || historyOpen) ? 348 : 0 }}
              fitRequest={fitRequest}
              readOnly={viewOnly}
            />
          </main>

          <ProjectSidebar
            isOpen={sidebarOpen}
            onClose={() => setSidebarOpen(false)}
            ownedProjects={ownedProjects}
            sharedProjects={sharedProjects}
            onNewProject={actions.openCreate}
            onRename={actions.openRename}
            onDelete={actions.openDelete}
            activeProjectId={currentProject.id}
          />

          <AiSidebar
            isOpen={aiSidebarOpen}
            onClose={() => setAiSidebarOpen(false)}
            roomId={roomId}
            projectId={currentProject.id}
          />

          <HistoryPanel
            isOpen={historyOpen}
            projectId={currentProject.id}
            onClose={() => setHistoryOpen(false)}
            onRestored={() => setFitRequest((n) => n + 1)}
          />

          <ProjectDialogs {...actions} />
          <ProjectShareDialog
            projectId={currentProject.id}
            open={shareDialogOpen}
            onOpenChange={setShareDialogOpen}
          />
          <StarterTemplatesModal
            open={templatesOpen}
            onOpenChange={setTemplatesOpen}
            onImport={(template) => setPendingTemplate(template)}
          />
        </div>
        </ViewOnlyContext.Provider>
      </RoomProvider>
    </LiveblocksProvider>
  )
}
