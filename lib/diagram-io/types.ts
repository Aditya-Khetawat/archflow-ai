import type { CanvasEdge, CanvasNode } from "@/types/canvas"

/** The parts of a canvas node that export and import read or produce. */
export type DiagramNode = Pick<CanvasNode, "id" | "position" | "width" | "height"> & { data: CanvasNode["data"] }

/** The parts of a canvas edge that export and import read or produce. */
export type DiagramEdge = Pick<CanvasEdge, "id" | "source" | "target"> & {
  sourceHandle?: string | null
  targetHandle?: string | null
  data?: { label?: string }
}
