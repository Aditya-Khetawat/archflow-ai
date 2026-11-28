import type { LiveMap, LiveObject } from "@liveblocks/client"
import type { LiveblocksNode, LiveblocksEdge } from "@liveblocks/react-flow"
import type { CanvasNode, CanvasEdge } from "@/types/canvas"

declare global {
  interface Liveblocks {
    Presence: {
      cursor: { x: number; y: number } | null;
      thinking: boolean;
    };

    Storage: {
      flow: LiveObject<{
        nodes: LiveMap<string, LiveblocksNode<CanvasNode>>;
        edges: LiveMap<string, LiveblocksEdge<CanvasEdge>>;
      }>;
      chat: LiveMap<string, {
        sender: string;
        senderId?: string; // absent on messages written before server-side chat
        role: "user" | "assistant";
        content: string;
        createdAt: number; // ms since epoch
      }>;
      architect: LiveMap<string, {
        sender: string;
        senderId?: string; // absent on messages written before server-side chat
        role: "user" | "assistant";
        content: string;
        createdAt: number; // ms since epoch
      }>;
      // Pre-AI canvas states for "Undo AI change" (see lib/canvas-snapshots.ts).
      // Optional: rooms created before this feature don't have it until the first AI run.
      snapshots?: LiveMap<string, { createdAt: number; flow: string }>;
    };

    UserMeta: {
      id: string;
      info: {
        name: string;
        avatar: string;
        color: string;
      };
    };

    RoomEvent:
      | { type: "ai-status"; message: string; status: "start" | "thinking" | "complete" | "error" };

    ThreadMetadata: Record<string, never>;

    FeedMessageData: {
      // ai-status-feed
      text?: string;
      status?: "start" | "thinking" | "complete" | "error";
      // ai-chat feed
      sender?: string;
      role?: "user" | "assistant";
      content?: string;
      timestamp?: string;
    };

    RoomInfo: Record<string, never>;
  }
}

export {};
