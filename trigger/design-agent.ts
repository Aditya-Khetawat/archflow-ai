import { task } from "@trigger.dev/sdk/v3";
import { generateText, hasToolCall, stepCountIs, tool } from "ai";
import { z } from "zod";
import { LiveObject } from "@liveblocks/client";
import type { LiveblocksNode, LiveblocksEdge } from "@liveblocks/react-flow";
import { getLiveblocks } from "@/lib/liveblocks";
import { EDGE_SYNC_CONFIG, NODE_SYNC_CONFIG, saveSnapshot } from "@/lib/canvas-snapshots";
import { appendMessageToRoot } from "@/lib/room-messages";
import { logger } from "@/lib/logger";
// Type-only: the agent core stays free of Prisma so it can run outside Trigger (tests, E2E).
import type { Flow } from "@/lib/canvas-versions";
import { layoutGraph, nodeSize, pickHandles, type Box } from "@/lib/diagram-layout";
import { NODE_COLORS, SHAPE_DEFAULTS, NODE_SHAPES } from "@/types/canvas";
import type { CanvasNode, CanvasEdge, NodeShape } from "@/types/canvas";
import { GEMINI_MAX_RETRIES, google, withGeminiFallback } from "@/lib/gemini";

export { MAX_SNAPSHOTS } from "@/lib/canvas-snapshots";

const AI_USER_ID = "archflow-ai";
const AI_USER_INFO = { name: "ArchFlow AI", avatar: "", color: "#6457f9" };
const FAILURE_MESSAGE = "ArchFlow AI couldn't complete that request. Your canvas was not changed.";

const assistantMessage = (content: string) => ({
  sender: AI_USER_INFO.name,
  senderId: AI_USER_ID,
  role: "assistant" as const,
  content,
  createdAt: Date.now(),
});

const COLOR_NAMES = ["neutral", "blue", "purple", "orange", "red", "pink", "green", "teal"];

function buildSystemPrompt(): string {
  const colorGuide = NODE_COLORS.map(
    (c, i) => `  ${i} (${COLOR_NAMES[i]}): fill=${c.fill} text=${c.text}`
  ).join("\n");

  return `You are ArchFlow AI, an expert system architect that generates technical architecture diagrams on a collaborative canvas.

ALLOWED SHAPES (use exact value):
- rectangle  → services, APIs, microservices, components
- cylinder   → databases, storage, caches
- hexagon    → external systems, third-party services, boundaries
- circle     → events, triggers, endpoints, user entry-points
- diamond    → decision gateways, conditionals
- pill       → processes, workflows, jobs

COLOR PALETTE (colorIndex 0-7):
${colorGuide}
Recommended mapping:
- 1 (blue)   → APIs, services, servers
- 7 (teal)   → databases, storage
- 3 (orange) → message queues, brokers, async flows
- 6 (green)  → success paths, healthy services, CDN
- 2 (purple) → auth, security, identity
- 5 (pink)   → user-facing UI, clients
- 0 (neutral)→ generic / unclassified

LAYOUT RULES:
- Start top-left at approximately x=100, y=80
- Horizontal gap between sibling nodes: 240-280px
- Vertical gap between rows: 160-200px
- Group related nodes in horizontal rows; use vertical rows for sequential flows
- Edge IDs must be unique, e.g. "edge-api-auth", "edge-1"
- Node IDs must be unique short slugs, e.g. "api-gateway", "user-db", "auth-service"

GENERATION RULES:
- Create 5-12 nodes; do not overcrowd
- Add edges to show data/request flow
- Prefer clear left→right or top→bottom flows
- When the canvas already has nodes, extend or modify instead of replacing unless asked

INSTRUCTIONS:
- Call addNode for each node you want to place on the canvas
- Call addEdge for each connection between nodes
- Call finalizeDesign last with a 1-2 sentence summary of what was designed
- You can make many tool calls at once. Keep going until every component and connection the user asked for is placed; only then call finalizeDesign`;
}

function clampColor(idx: number): number {
  return Math.min(Math.max(Math.round(idx ?? 0), 0), NODE_COLORS.length - 1);
}

const canvasTools = {
  addNode: tool({
    description: "Add a new node to the canvas",
    inputSchema: z.object({
      id: z.string().describe('Unique slug ID e.g. "api-gateway", "user-db"'),
      label: z.string().describe("Display label for the node"),
      shape: z.enum(NODE_SHAPES).describe("Node shape"),
      colorIndex: z.number().int().min(0).max(7).describe("Color palette index 0-7"),
      x: z.number().describe("X position in pixels"),
      y: z.number().describe("Y position in pixels"),
    }),
  }),
  moveNode: tool({
    description: "Move an existing node to a new position",
    inputSchema: z.object({
      id: z.string().describe("ID of the node to move"),
      x: z.number(),
      y: z.number(),
    }),
  }),
  resizeNode: tool({
    description: "Resize an existing node",
    inputSchema: z.object({
      id: z.string(),
      width: z.number().positive(),
      height: z.number().positive(),
    }),
  }),
  updateNodeData: tool({
    description: "Update the label, shape, or color of an existing node",
    inputSchema: z.object({
      id: z.string(),
      label: z.string().optional(),
      shape: z.enum(NODE_SHAPES).optional(),
      colorIndex: z.number().int().min(0).max(7).optional(),
    }),
  }),
  deleteNode: tool({
    description: "Delete a node from the canvas",
    inputSchema: z.object({
      id: z.string(),
    }),
  }),
  addEdge: tool({
    description: "Add a directed edge between two nodes",
    inputSchema: z.object({
      id: z.string().describe('Unique edge ID e.g. "edge-api-db"'),
      source: z.string().describe("Source node ID"),
      target: z.string().describe("Target node ID"),
      label: z.string().optional().describe("Optional edge label"),
    }),
  }),
  deleteEdge: tool({
    description: "Delete an edge from the canvas",
    inputSchema: z.object({
      id: z.string(),
    }),
  }),
  finalizeDesign: tool({
    description: "Complete the design and provide a summary — call this last",
    inputSchema: z.object({
      summary: z.string().describe("1-2 sentence description of the designed architecture"),
    }),
  }),
};

type ToolName = keyof typeof canvasTools;
type ToolCall = { toolName: ToolName; input: Record<string, unknown> };

type AiStatus = "start" | "thinking" | "complete" | "error";
type AiStatusEvent = { type: "ai-status"; message: string; status: AiStatus };
type StorageNode = { get(key: string): unknown; set(key: string, value: unknown): void };

export interface DesignAgentDeps {
  liveblocks: {
    getStorageDocument(roomId: string, format: "json"): Promise<unknown>;
    mutateStorage(
      roomId: string,
      fn: (ctx: { root: StorageNode }) => void | Promise<void>
    ): Promise<unknown>;
    broadcastEvent(roomId: string, event: AiStatusEvent): Promise<unknown>;
    setPresence(
      roomId: string,
      opts: {
        userId: string;
        data: { cursor: null; thinking: boolean };
        userInfo: typeof AI_USER_INFO;
        ttl: number;
      }
    ): Promise<unknown>;
  };
  /** Asks the model for a plan; returns the tool calls it made. */
  generate(args: { system: string; prompt: string }): Promise<ToolCall[]>;
  /** Records the canvas from before an applied AI change in version history. */
  saveVersion?(flow: Flow, prompt: string): Promise<void>;
}

type DesignPayload = { prompt: string; roomId: string; userId: string };

/** Planning attempts before applying the most complete partial plan. */
export const MAX_PLAN_ATTEMPTS = 2;

/**
 * A plan is finished when the model calls finalizeDesign. Smaller fallback models
 * sometimes stop after one or two tool calls; ask again, and if the model still
 * doesn't finish, use the attempt with the most actions.
 */
async function planDesign(deps: DesignAgentDeps, args: { system: string; prompt: string }) {
  let best: ToolCall[] = [];
  for (let attempt = 1; attempt <= MAX_PLAN_ATTEMPTS; attempt++) {
    const calls = await deps.generate(args);
    if (calls.some((c) => c.toolName === "finalizeDesign")) return { toolCalls: calls, finished: true };
    if (calls.length > best.length) best = calls;
    logger.warn("design_agent.plan_incomplete", { attempt, toolCalls: calls.length });
  }
  return { toolCalls: best, finished: false };
}

type StoredNode = {
  position?: { x: number; y: number };
  width?: number;
  height?: number;
  data?: { label?: string; shape?: NodeShape };
};
type StoredEdge = { source: string; target: string; data?: { label?: string } };

/** Compact text description of the canvas for the model, plus node boxes for layout. */
function describeCanvas(doc: unknown): { context: string; nodeIds: Set<string>; boxes: Map<string, Box> } {
  const flow = (doc as { flow?: { nodes?: Record<string, StoredNode>; edges?: Record<string, StoredEdge> } } | null)?.flow;
  const nodes = Object.entries(flow?.nodes ?? {});
  const boxes = new Map<string, Box>();
  for (const [id, n] of nodes) {
    const size = SHAPE_DEFAULTS[n.data?.shape ?? "rectangle"] ?? SHAPE_DEFAULTS.rectangle;
    boxes.set(id, {
      x: n.position?.x ?? 0,
      y: n.position?.y ?? 0,
      width: n.width ?? size.width,
      height: n.height ?? size.height,
    });
  }
  const nodeIds = new Set(boxes.keys());
  if (nodeIds.size === 0) {
    return { context: "The canvas is currently empty — create a fresh design.", nodeIds, boxes };
  }

  const nodeLines = nodes.map(([id, n]) => {
    const b = boxes.get(id)!;
    return `- ${id}: ${n.data?.label ?? ""} (${n.data?.shape ?? "rectangle"}) at ${Math.round(b.x)},${Math.round(b.y)}`;
  });
  const edgeLines = Object.values(flow?.edges ?? {}).map(
    (e) => `- ${e.source} -> ${e.target}${e.data?.label ? ` [${e.data.label}]` : ""}`
  );
  return {
    context: [
      `Canvas has ${nodeIds.size} existing node(s). Use these ids to modify them.`,
      "Nodes:",
      ...nodeLines,
      "Connections:",
      ...(edgeLines.length ? edgeLines : ["(none)"]),
      "Extend or modify based on the request; only clear if explicitly asked.",
    ].join("\n"),
    nodeIds,
    boxes,
  };
}

/**
 * Turns the model's plan into a tidy diagram: sizes nodes to their labels, lays out a
 * fresh design (the model's own coordinates often overlap), keeps the user's layout
 * when extending, and attaches every new edge to the facing sides of its nodes.
 */
function arrangePlan(actions: ToolCall[], existing: Map<string, Box>, fresh: boolean): ToolCall[] {
  const boxes = new Map(existing);
  const sized = actions.map((call) => {
    if (call.toolName !== "addNode") return call;
    const input = call.input as { label: string; shape: NodeShape };
    return { ...call, input: { ...call.input, ...nodeSize(input.shape, input.label) } };
  });

  if (fresh) {
    const adds = sized.filter((c) => c.toolName === "addNode").map((c) => c.input as { id: string; width: number; height: number });
    const links = sized.filter((c) => c.toolName === "addEdge").map((c) => c.input as { source: string; target: string });
    const positions = layoutGraph(adds, links);
    for (const call of sized) {
      if (call.toolName === "addNode") Object.assign(call.input, positions.get(String(call.input.id)));
    }
  }

  return sized.map((call) => {
    const input = call.input as Record<string, number | string>;
    switch (call.toolName) {
      case "addNode":
        boxes.set(String(input.id), { x: +input.x, y: +input.y, width: +input.width, height: +input.height });
        return call;
      case "moveNode": {
        const b = boxes.get(String(input.id));
        if (b) boxes.set(String(input.id), { ...b, x: +input.x, y: +input.y });
        return call;
      }
      case "deleteNode":
        boxes.delete(String(input.id));
        return call;
      case "addEdge": {
        const from = boxes.get(String(input.source));
        const to = boxes.get(String(input.target));
        return from && to ? { ...call, input: { ...call.input, ...pickHandles(from, to) } } : call;
      }
      default:
        return call;
    }
  });
}

/** Keeps only tool calls that reference nodes which will exist when they run. */
function validatePlan(calls: ToolCall[], existingNodeIds: Set<string>): ToolCall[] {
  const nodeIds = new Set(existingNodeIds);
  const valid: ToolCall[] = [];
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

/**
 * Plans a change with the model, then applies it to the room in one storage write.
 * On any failure the canvas is left exactly as it was and the error is rethrown.
 */
export async function runDesignAgent(payload: DesignPayload, deps: DesignAgentDeps) {
  const { liveblocks: lb } = deps;
  const status = (message: string, s: AiStatus) =>
    lb.broadcastEvent(payload.roomId, { type: "ai-status", message, status: s }).catch(() => {});

  await lb
    .setPresence(payload.roomId, {
      userId: AI_USER_ID,
      data: { cursor: null, thinking: true },
      userInfo: AI_USER_INFO,
      ttl: 120_000,
    })
    .catch(() => {});
  await status("ArchFlow AI is analyzing your request…", "start");

  try {
    const doc = await lb.getStorageDocument(payload.roomId, "json").catch(() => null);
    const { context, nodeIds, boxes } = describeCanvas(doc);

    const { toolCalls, finished } = await planDesign(deps, {
      system: buildSystemPrompt(),
      prompt: `User request: ${payload.prompt}\n\n${context}`,
    });
    if (toolCalls.length === 0) {
      throw new Error("AI did not generate any design actions. Please refine your prompt.");
    }

    const finalSummary = (toolCalls.find((c) => c.toolName === "finalizeDesign")?.input as { summary?: string } | undefined)
      ?.summary;
    const summary = finished
      ? finalSummary ?? "Design applied to canvas."
      : "I applied what I had, but the design may be incomplete: the model stopped before finishing. Ask again to extend it.";
    const actions = arrangePlan(validatePlan(toolCalls, nodeIds), boxes, nodeIds.size === 0);
    const addCount = actions.filter((c) => c.toolName === "addNode").length;

    if (actions.length > 0) {
      await status(`Placing ${addCount} node${addCount !== 1 ? "s" : ""} on the canvas…`, "thinking");
    }
    // One atomic write: snapshot, canvas changes and the reply land together.
    let before: Flow | null = null;
    await lb.mutateStorage(payload.roomId, ({ root }) => {
      const flow = root.get("flow") as (StorageNode & { toJSON(): unknown }) | undefined;
      const nodes = flow?.get("nodes") as LiveMapLike<LiveblocksNode<CanvasNode>> | undefined;
      const edges = flow?.get("edges") as LiveMapLike<LiveblocksEdge<CanvasEdge>> | undefined;
      if (!flow || !nodes || !edges) {
        // Never report success for a design that couldn't be applied.
        throw new Error("This project's canvas isn't initialised; open it once and try again.");
      }
      if (actions.length > 0) {
        before = flow.toJSON() as Flow;
        saveSnapshot(root, flow);
        for (const call of actions) applyToolCall(call, nodes, edges);
      }
      appendMessageToRoot(root, "architect", assistantMessage(summary));
    });

    await status(summary, "complete");
    if (before && deps.saveVersion) {
      // History is best-effort and comes after the user sees completion: the room
      // snapshot still backs "Undo AI change" if the database is slow or down.
      await deps.saveVersion(before, payload.prompt).catch((err) =>
        logger.error("design_agent.version_save_failed", { roomId: payload.roomId, err })
      );
    }
    return { success: true, actionsApplied: actions.length, summary };
  } catch (error) {
    logger.error("design_agent.run_failed", { roomId: payload.roomId, err: error });
    await lb
      .mutateStorage(payload.roomId, ({ root }) => {
        appendMessageToRoot(root, "architect", assistantMessage(FAILURE_MESSAGE));
      })
      .catch(() => {});
    await status(FAILURE_MESSAGE, "error");
    throw error;
  } finally {
    await lb
      .setPresence(payload.roomId, {
        userId: AI_USER_ID,
        data: { cursor: null, thinking: false },
        userInfo: AI_USER_INFO,
        ttl: 3_000,
      })
      .catch(() => {});
  }
}

/** Model turns per planning attempt; generation stops early once finalizeDesign is called. */
const MAX_PLANNING_STEPS = 6;

/**
 * Tools for the multi-step loop. Each call is only acknowledged: the plan is validated
 * and applied by runDesignAgent once the model has finished, never mid-generation.
 */
const plannerTools = Object.fromEntries(
  Object.entries(canvasTools).map(([name, t]) => [name, { ...t, execute: async () => ({ ok: true }) }])
) as unknown as typeof canvasTools;

export const designAgent = task({
  id: "design-agent",
  retry: { maxAttempts: 1 }, // model fallback happens inside withGeminiFallback
  run: async (payload: DesignPayload) =>
    runDesignAgent(payload, {
      liveblocks: getLiveblocks() as unknown as DesignAgentDeps["liveblocks"],
      saveVersion: async (flow, prompt) => {
        const { createVersion } = await import("@/lib/canvas-versions");
        await createVersion({
          projectId: payload.roomId,
          kind: "AI",
          label: prompt.trim().slice(0, 120),
          author: { id: null, name: "ArchFlow AI" },
          flow,
        });
      },
      generate: async ({ system, prompt }) => {
        const result = await withGeminiFallback(
          (model) =>
            generateText({
              model: google(model),
              maxRetries: GEMINI_MAX_RETRIES,
              system,
              prompt,
              tools: plannerTools,
              toolChoice: "required",
              stopWhen: [hasToolCall("finalizeDesign"), stepCountIs(MAX_PLANNING_STEPS)],
              // Covers several planning turns; a model past this moves the chain on.
              abortSignal: AbortSignal.timeout(90_000),
            }),
          "design-agent"
        );
        return result.steps.flatMap((s) => s.toolCalls) as ToolCall[];
      },
    }),
});


type LiveNodeLike = { get(k: string): unknown; set(k: string, v: unknown): void };
type LiveMapLike<T> = {
  get(id: string): T | undefined;
  set(id: string, value: T): void;
  delete(id: string): boolean;
};

function applyToolCall(
  call: ToolCall,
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
