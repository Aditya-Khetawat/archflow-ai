"use client"

import { useCallback, useEffect, useMemo, useRef } from "react"
import { useMyPresence, useRoom, useStorage } from "@liveblocks/react"
import {
  ReactFlow,
  Background,
  BackgroundVariant,
  ConnectionMode,
  ConnectionLineType,
  MarkerType,
  useNodes,
  useEdges,
} from "@xyflow/react"
import "@xyflow/react/dist/style.css"
import { useReactFlow } from "@xyflow/react"
import type { Connection } from "@xyflow/react"
import { useLiveblocksFlow } from "@liveblocks/react-flow"
import { useUndo, useRedo, useCanUndo, useCanRedo } from "@liveblocks/react"
import type { CanvasNode, CanvasEdge, NodeShape } from "@/types/canvas"
import { NODE_COLORS } from "@/types/canvas"
import { CanvasNodeComponent } from "@/components/editor/canvas/canvas-node"
import { CanvasEdgeComponent } from "@/components/editor/canvas/canvas-edge"
import { ShapePanel } from "@/components/editor/canvas/shape-panel"
import { CanvasControls } from "@/components/editor/canvas/canvas-controls"
import { PresenceCursors } from "@/components/editor/canvas/presence-cursors"
import { CollaboratorAvatars } from "@/components/editor/canvas/collaborator-avatars"
import { useKeyboardShortcuts } from "@/hooks/useKeyboardShortcuts"
import type { CanvasTemplate } from "@/components/editor/starter-templates"
import { CanvasReadOnlyContext } from "@/components/editor/canvas/read-only-context"
import { useVersionCheckpoints } from "@/hooks/useVersionCheckpoints"
import { parseProposalActions, planDiff } from "@/lib/ai-proposal"
import type { NodeChange, EdgeChange } from "@xyflow/react"

const nodeTypes = { canvasNode: CanvasNodeComponent }
const edgeTypes = { canvasEdge: CanvasEdgeComponent }

const CONNECTION_LINE_STYLE: React.CSSProperties = {
  stroke: "rgba(255,255,255,0.4)",
  strokeWidth: 1.5,
  strokeLinecap: "round",
}

let nodeCounter = 0
let edgeCounter = 0

function generateNodeId(shape: string): string {
  return `${shape}-${Date.now()}-${++nodeCounter}`
}

function generateEdgeId(): string {
  return `edge-${Date.now()}-${++edgeCounter}`
}

interface CanvasEditorProps {
  projectId: string
  pendingTemplate?: CanvasTemplate | null
  onTemplateImported?: () => void
  /** View-only canvas (public demo): no editing, saving or history. */
  readOnly?: boolean
  /** Width in px covered by floating panels on each side; fitting the view keeps nodes clear of them. */
  insets?: { left: number; right: number }
  /** Increment to re-frame the canvas (e.g. after restoring a version). */
  fitRequest?: number
}

const noop = () => {}

// Must be a stable object: React Flow copies this prop into its store on every change,
// which would overwrite the options of a fitView() call that is still queued (such as
// the inset-aware re-fit after an AI change) if a re-render lands before it runs.
const READ_ONLY_FIT_OPTIONS = { padding: 0.15 }

export function CanvasEditor({ projectId, pendingTemplate, onTemplateImported, readOnly = false, insets, fitRequest = 0 }: CanvasEditorProps) {
  const { nodes, edges, onNodesChange, onEdgesChange, onDelete } =
    useLiveblocksFlow<CanvasNode, CanvasEdge>({ suspense: true })

  const reactFlow = useReactFlow()
  const room = useRoom()

  const insetLeft = insets?.left ?? 0
  const insetRight = insets?.right ?? 0
  const fitToVisibleArea = useCallback(
    (duration = 300) =>
      reactFlow.fitView({
        duration,
        padding: { top: "48px", bottom: "96px", left: `${insetLeft + 32}px`, right: `${insetRight + 32}px` },
      }),
    [reactFlow, insetLeft, insetRight]
  )

  // Re-frame the diagram for everyone in the room when an AI change lands (or is undone).
  // The agent saves a snapshot in the same atomic storage write as its canvas changes,
  // so a new latest snapshot means the new nodes have arrived too. (Fitting on the
  // "complete" broadcast raced with storage sync: it could arrive before the nodes.)
  // A new pending proposal re-frames too, so its ghost changes are in view.
  const latestSnapshotAt = useStorage((root) =>
    Math.max(root.proposal?.createdAt ?? 0, ...Object.values(root.snapshots ?? {}).map((s) => s.createdAt))
  )
  const seenSnapshotAtRef = useRef(latestSnapshotAt)
  useEffect(() => {
    if (latestSnapshotAt === seenSnapshotAtRef.current) return
    seenSnapshotAtRef.current = latestSnapshotAt
    // Give React Flow a moment to measure the new nodes before fitting.
    const timer = setTimeout(() => fitToVisibleArea(400), 120)
    return () => clearTimeout(timer)
  }, [latestSnapshotAt, fitToVisibleArea])

  // Frame the diagram between the side panels when a project opens with one already on
  // it. (An empty canvas needs no initial fit: imports and AI changes re-fit themselves.)
  // "Done" is recorded only when the fit runs, so if the panels settle during the delay
  // (and fitToVisibleArea changes), the fit is rescheduled rather than lost.
  const didInitialFitRef = useRef(readOnly || nodes.length === 0)
  useEffect(() => {
    if (didInitialFitRef.current) return
    const timer = setTimeout(() => {
      didInitialFitRef.current = true
      fitToVisibleArea(0)
    }, 150)
    return () => clearTimeout(timer)
  }, [fitToVisibleArea])

  useEffect(() => {
    if (fitRequest === 0) return
    const timer = setTimeout(() => fitToVisibleArea(400), 120)
    return () => clearTimeout(timer)
  }, [fitRequest, fitToVisibleArea])

  useVersionCheckpoints(projectId, !readOnly)

  // A pending AI proposal is drawn as display-only "ghost" changes on top of the real
  // canvas: added (green), changed (amber, with the proposed label) and removed (red).
  const proposal = useStorage((root) => root.proposal ?? null)
  const storedFlow = useStorage((root) => root.flow)
  const diff = useMemo(() => {
    if (!proposal || !storedFlow) return null
    const actions = parseProposalActions(proposal.actions)
    if (!actions) return null
    try {
      return planDiff(actions, {
        nodes: storedFlow.nodes as Record<string, unknown>,
        edges: storedFlow.edges as Record<string, unknown>,
      })
    } catch {
      return null
    }
  }, [proposal, storedFlow])

  const ghostIds = useMemo(
    () => new Set([...(diff?.addedNodes ?? []).map((n) => n.id), ...(diff?.addedEdges ?? []).map((e) => e.id)]),
    [diff]
  )
  const displayNodes = useMemo(() => {
    if (!diff) return nodes
    const removed = new Set(diff.removedNodeIds)
    const changed = new Map(diff.changedNodes.map((n) => [n.id, n]))
    const shown = nodes.map((n) =>
      removed.has(n.id)
        ? { ...n, className: "ai-remove" }
        : changed.has(n.id)
          ? { ...n, data: { ...n.data, ...changed.get(n.id)!.data }, className: "ai-change" }
          : n
    )
    const added = diff.addedNodes.map((n) => ({
      ...n,
      className: "ai-add",
      draggable: false,
      selectable: false,
      connectable: false,
      deletable: false,
    }))
    return [...shown, ...added] as CanvasNode[]
  }, [nodes, diff])
  const displayEdges = useMemo(() => {
    if (!diff) return edges
    const removed = new Set(diff.removedEdgeIds)
    const shown = edges.map((e) => (removed.has(e.id) ? { ...e, className: "ai-remove" } : e))
    const added = diff.addedEdges.map((e) => ({ ...e, className: "ai-add", selectable: false, deletable: false }))
    return [...shown, ...added] as CanvasEdge[]
  }, [edges, diff])

  // Ghosts never reach storage, even when React Flow measures them.
  const onDisplayNodesChange = useCallback(
    (changes: NodeChange<CanvasNode>[]) =>
      onNodesChange(changes.filter((c) => !("id" in c) || !ghostIds.has(c.id))),
    [onNodesChange, ghostIds]
  )
  const onDisplayEdgesChange = useCallback(
    (changes: EdgeChange<CanvasEdge>[]) =>
      onEdgesChange(changes.filter((c) => !("id" in c) || !ghostIds.has(c.id))),
    [onEdgesChange, ghostIds]
  )

  const { screenToFlowPosition, zoomIn, zoomOut } = reactFlow
  const wrapperRef = useRef<HTMLDivElement>(null)

  // Keep stable refs to the latest nodes/edges so the import effect
  // can read current state without being in its dependency array.
  const nodesRef = useRef(nodes)
  const edgesRef = useRef(edges)

  useEffect(() => {
    nodesRef.current = nodes
    edgesRef.current = edges
  })

  useEffect(() => {
    if (!pendingTemplate) return
    // @liveblocks/react-flow ignores "remove" changes in onNodesChange/onEdgesChange;
    // deletions must go through onDelete. Batched so one undo reverts the whole import.
    room.batch(() => {
      onDelete({ nodes: nodesRef.current, edges: edgesRef.current })
      onNodesChange(pendingTemplate.nodes.map((nd) => ({ type: "add" as const, item: nd })))
      onEdgesChange(pendingTemplate.edges.map((ed) => ({ type: "add" as const, item: ed })))
    })

    onTemplateImported?.()
    setTimeout(() => fitToVisibleArea(), 120)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pendingTemplate])

  // One-time restore for older projects: if the room is empty but a Blob snapshot
  // from the previous autosave exists, load it. The canvas otherwise lives in Liveblocks.
  const didLoadRef = useRef(false)
  useEffect(() => {
    if (didLoadRef.current || readOnly) return
    didLoadRef.current = true

    if (nodesRef.current.length > 0 || edgesRef.current.length > 0) return

    fetch(`/api/projects/${projectId}/canvas`)
      .then((res) => res.json())
      .then(({ canvas }: { canvas: { nodes: CanvasNode[]; edges: CanvasEdge[] } | null }) => {
        if (!canvas) return
        if (canvas.nodes?.length) {
          onNodesChange(canvas.nodes.map((nd) => ({ type: "add" as const, item: nd })))
        }
        if (canvas.edges?.length) {
          onEdgesChange(canvas.edges.map((ed) => ({ type: "add" as const, item: ed })))
        }
        setTimeout(() => fitToVisibleArea(), 120)
      })
      .catch(() => {})
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])


  // Delete selected nodes/edges on Delete or Backspace via Liveblocks mutation helpers.
  const rfNodes = useNodes<CanvasNode>()
  const rfEdges = useEdges<CanvasEdge>()
  const rfNodesRef = useRef(rfNodes)
  const rfEdgesRef = useRef(rfEdges)
  useEffect(() => {
    rfNodesRef.current = rfNodes
    rfEdgesRef.current = rfEdges
  })
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (readOnly || (e.key !== "Delete" && e.key !== "Backspace")) return
      const target = e.target as HTMLElement
      if (target.tagName === "INPUT" || target.tagName === "TEXTAREA" || target.isContentEditable) return
      const selNodes = rfNodesRef.current.filter((n) => n.selected)
      const selEdges = rfEdgesRef.current.filter((ed) => ed.selected)
      if (selNodes.length || selEdges.length) onDelete({ nodes: selNodes, edges: selEdges })
    }
    window.addEventListener("keydown", onKeyDown)
    return () => window.removeEventListener("keydown", onKeyDown)
  }, [onDelete, readOnly])

  const [, updateMyPresence] = useMyPresence()

  const onMouseMove = useCallback(
    (event: React.MouseEvent) => {
      updateMyPresence({ cursor: screenToFlowPosition({ x: event.clientX, y: event.clientY }) })
    },
    [screenToFlowPosition, updateMyPresence]
  )

  const onMouseLeave = useCallback(() => {
    updateMyPresence({ cursor: null })
  }, [updateMyPresence])

  const undo = useUndo()
  const redo = useRedo()
  const canUndo = useCanUndo()
  const canRedo = useCanRedo()

  useKeyboardShortcuts({ reactFlow, undo: readOnly ? noop : undo, redo: readOnly ? noop : redo })

  const onConnect = useCallback(
    (connection: Connection) => {
      if (!connection.source || !connection.target) return
      onEdgesChange([
        {
          type: "add",
          item: {
            id: generateEdgeId(),
            source: connection.source,
            target: connection.target,
            sourceHandle: connection.sourceHandle ?? null,
            targetHandle: connection.targetHandle ?? null,
            type: "canvasEdge",
            data: { label: "" },
            markerEnd: {
              type: MarkerType.ArrowClosed,
              color: "rgba(255,255,255,0.4)",
              width: 16,
              height: 16,
            },
          } as CanvasEdge,
        },
      ])
    },
    [onEdgesChange]
  )

  const onDragOver = useCallback((event: React.DragEvent) => {
    event.preventDefault()
    event.dataTransfer.dropEffect = "copy"
  }, [])

  const onDrop = useCallback(
    (event: React.DragEvent) => {
      event.preventDefault()
      if (readOnly) return

      const raw = event.dataTransfer.getData("application/ghost-shape")
      if (!raw) return

      let payload: { shape: NodeShape; size: { width: number; height: number } }
      try {
        payload = JSON.parse(raw)
      } catch {
        return
      }

      const center = screenToFlowPosition({ x: event.clientX, y: event.clientY })
      const position = {
        x: center.x - payload.size.width / 2,
        y: center.y - payload.size.height / 2,
      }

      const id = generateNodeId(payload.shape)
      const newNode: CanvasNode = {
        id,
        type: "canvasNode",
        position,
        data: { label: "", color: NODE_COLORS[0].fill, textColor: NODE_COLORS[0].text, shape: payload.shape },
        width: payload.size.width,
        height: payload.size.height,
      }

      onNodesChange([{ type: "add", item: newNode }])
    },
    [screenToFlowPosition, onNodesChange, readOnly]
  )

  return (
    <CanvasReadOnlyContext.Provider value={readOnly}>
    <div
      ref={wrapperRef}
      className="relative h-full w-full"
      onDragOver={onDragOver}
      onDrop={onDrop}
      onMouseMove={onMouseMove}
      onMouseLeave={onMouseLeave}
    >
      <ReactFlow
        nodes={displayNodes}
        edges={displayEdges}
        // Read-only tokens can't write storage, and React Flow emits changes even when it
        // only measures nodes, so nothing is forwarded in read-only mode.
        onNodesChange={readOnly ? undefined : onDisplayNodesChange}
        onEdgesChange={readOnly ? undefined : onDisplayEdgesChange}
        onConnect={onConnect}
        nodeTypes={nodeTypes}
        edgeTypes={edgeTypes}
        connectionMode={ConnectionMode.Loose}
        connectionLineStyle={CONNECTION_LINE_STYLE}
        connectionLineType={ConnectionLineType.SmoothStep}
        nodesDraggable={!readOnly}
        nodesConnectable={!readOnly}
        elementsSelectable={!readOnly}
        deleteKeyCode={readOnly ? null : undefined}
        fitView={readOnly}
        fitViewOptions={READ_ONLY_FIT_OPTIONS}
        minZoom={0.2}
        className="bg-bg-base"
      >
        {/* A cutting mat: fine rules every square, stronger ones every five. */}
        <Background id="mat-minor" variant={BackgroundVariant.Lines} gap={24} lineWidth={1} color="rgba(238, 234, 225, 0.028)" />
        <Background id="mat-major" variant={BackgroundVariant.Lines} gap={120} lineWidth={1} color="rgba(238, 234, 225, 0.06)" />
      </ReactFlow>
      <CanvasControls
        onZoomIn={() => zoomIn({ duration: 200 })}
        onZoomOut={() => zoomOut({ duration: 200 })}
        onFitView={() => fitToVisibleArea(200)}
        onUndo={undo}
        onRedo={redo}
        canUndo={canUndo}
        canRedo={canRedo}
        showHistory={!readOnly}
        offsetLeft={insetLeft}
      />
      {!readOnly && <ShapePanel />}
      <PresenceCursors />
      <CollaboratorAvatars offsetRight={insetRight} />
    </div>
    </CanvasReadOnlyContext.Provider>
  )
}
