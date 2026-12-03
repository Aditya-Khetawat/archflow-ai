"use client"

import { ClientSideSuspense } from "@liveblocks/react"
import { ReactFlowProvider } from "@xyflow/react"
import { CanvasEditor } from "@/components/editor/canvas/canvas-editor"
import { BoardLoader } from "@/components/board-loader"
import type { CanvasTemplate } from "@/components/editor/starter-templates"

interface CanvasRoomProps {
  projectId: string
  pendingTemplate?: CanvasTemplate | null
  onTemplateImported?: () => void
  readOnly?: boolean
  insets?: { left: number; right: number }
  /** Increment to re-frame the canvas (e.g. after restoring a version). */
  fitRequest?: number
}

export function CanvasRoom({ projectId, pendingTemplate, onTemplateImported, readOnly, insets, fitRequest }: CanvasRoomProps) {
  return (
    <div className="h-full w-full">
      <ClientSideSuspense fallback={<CanvasLoading />}>
        <ReactFlowProvider>
          <CanvasEditor
            projectId={projectId}
            pendingTemplate={pendingTemplate}
            onTemplateImported={onTemplateImported}
            readOnly={readOnly}
            insets={insets}
            fitRequest={fitRequest}
          />
        </ReactFlowProvider>
      </ClientSideSuspense>
    </div>
  )
}

function CanvasLoading() {
  return <BoardLoader label="Connecting to the board…" />
}
