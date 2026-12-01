import { LiveObject } from "@liveblocks/client"
import type { LiveblocksEdge, LiveblocksNode } from "@liveblocks/react-flow"
import { EDGE_SYNC_CONFIG, NODE_SYNC_CONFIG } from "@/lib/canvas-snapshots"
import { NODE_COLORS, SHAPE_DEFAULTS, type CanvasEdge, type CanvasNode, type NodeShape } from "@/types/canvas"

/**
 * The AI agent's canvas plan: validated, laid-out tool calls. Shared by the agent
 * (applying to an empty canvas) and the browser (applying an approved proposal),
 * so both change the canvas in exactly the same way.
 */
export type PlanToolName =
  | "addNode"
  | "moveNode"
  | "resizeNode"
  | "updateNodeData"
  | "deleteNode"
  | "addEdge"
  | "deleteEdge"
  | "finalizeDesign"
export type PlanAction = { toolName: PlanToolName; input: Record<string, unknown> }

export function clampColor(idx: number): number {
  return Math.min(Math.max(Math.round(idx ?? 0), 0), NODE_COLORS.length - 1);
}

/** Keeps only tool calls that reference nodes which will exist when they run. */
export function validatePlan(calls: PlanAction[], existingNodeIds: Set<string>): PlanAction[] {
  const nodeIds = new Set(existingNodeIds);
  const valid: PlanAction[] = [];
  for (const call of calls) {
    const input = call.input ?? {};
    switch (call.toolName) {
      case "finalizeDesign":
        break;
      case "addNode":
        if (input.id && input.label) {
          nodeIds.add(String(input.id));
          valid.push(call);
        }
        break;
      case "deleteNode":
        nodeIds.delete(String(input.id));
        valid.push(call);
        break;
      case "addEdge":
        if (input.id && nodeIds.has(String(input.source)) && nodeIds.has(String(input.target))) {
          valid.push(call);
        }
        break;
      case "deleteEdge":
        valid.push(call);
        break;
      default:
        if (nodeIds.has(String(input.id))) valid.push(call);
    }
  }
  return valid;
}

type LiveNodeLike = { get(k: string): unknown; set(k: string, v: unknown): void };
export type LiveMapLike<T> = {
  get(id: string): T | undefined;
  set(id: string, value: T): void;
  delete(id: string): boolean;
};

export function applyToolCall(
  call: PlanAction,
  nodes: LiveMapLike<LiveblocksNode<CanvasNode>>,
  edges: LiveMapLike<LiveblocksEdge<CanvasEdge>>
) {
  const input = call.input;

  switch (call.toolName) {
    case "addNode": {
      const { id, label, shape, colorIndex, x, y, width, height } = input as {
        id: string;
        label: string;
        shape: NodeShape;
        colorIndex: number;
        x: number;
        y: number;
        width?: number;
        height?: number;
      };
      const ci = clampColor(colorIndex);
      const color = NODE_COLORS[ci];
      const fallback = SHAPE_DEFAULTS[shape] ?? SHAPE_DEFAULTS.rectangle;
      const size = { width: width ?? fallback.width, height: height ?? fallback.height };
      nodes.set(
        id,
        LiveObject.from(
          {
            id,
            type: "canvasNode",
            position: { x, y },
            data: { label, color: color.fill, textColor: color.text, shape },
            width: size.width,
            height: size.height,
          },
          NODE_SYNC_CONFIG
        ) as unknown as LiveblocksNode<CanvasNode>
      );
      break;
    }

    case "moveNode": {
      const { id, x, y } = input as { id: string; x: number; y: number };
      const n = nodes.get(id) as LiveNodeLike | undefined;
      if (n) n.set("position", { x, y });
      break;
    }

    case "resizeNode": {
      const { id, width, height } = input as { id: string; width: number; height: number };
      const n = nodes.get(id) as LiveNodeLike | undefined;
      if (n) {
        n.set("width", width);
        n.set("height", height);
      }
      break;
    }

    case "updateNodeData": {
      const { id, label, shape, colorIndex } = input as {
        id: string;
        label?: string;
        shape?: NodeShape;
        colorIndex?: number;
      };
      const n = nodes.get(id) as LiveNodeLike | undefined;
      if (n) {
        const data = n.get("data") as LiveNodeLike | undefined;
        if (!data) break;
        if (label !== undefined) data.set("label", label);
        if (shape !== undefined) data.set("shape", shape);
        if (colorIndex !== undefined) {
          const ci = clampColor(colorIndex);
          data.set("color", NODE_COLORS[ci].fill);
          data.set("textColor", NODE_COLORS[ci].text);
        }
      }
      break;
    }

    case "deleteNode": {
      const { id } = input as { id: string };
      nodes.delete(id);
      break;
    }

    case "addEdge": {
      const { id, source, target, label, sourceHandle, targetHandle } = input as {
        id: string;
        source: string;
        target: string;
        label?: string;
        sourceHandle?: string;
        targetHandle?: string;
      };
      edges.set(
        id,
        LiveObject.from(
          {
            id,
            type: "canvasEdge",
            source,
            target,
            sourceHandle: sourceHandle ?? null,
            targetHandle: targetHandle ?? null,
            data: { label: label ?? "" },
            markerEnd: {
              type: "arrowclosed",
              color: "rgba(255,255,255,0.4)",
              width: 16,
              height: 16,
            },
          },
          EDGE_SYNC_CONFIG
        ) as unknown as LiveblocksEdge<CanvasEdge>
      );
      break;
    }

    case "deleteEdge": {
      const { id } = input as { id: string };
      edges.delete(id);
      break;
    }
  }
}

/** Applies a whole plan to the canvas maps. */
export function applyPlan(
  actions: PlanAction[],
  nodes: LiveMapLike<LiveblocksNode<CanvasNode>>,
  edges: LiveMapLike<LiveblocksEdge<CanvasEdge>>
) {
  for (const call of actions) applyToolCall(call, nodes, edges)
}
