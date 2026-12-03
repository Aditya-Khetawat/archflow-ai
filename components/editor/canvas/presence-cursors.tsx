"use client"

import { useOthers } from "@liveblocks/react"
import { useViewport } from "@xyflow/react"
import { Loader2 } from "lucide-react"
import { NODE_COLORS } from "@/types/canvas"
import { inkFor } from "@/lib/ink"

export function PresenceCursors() {
  const others = useOthers()
  // This overlay covers the same box as the React Flow pane, so a flow position maps
  // to overlay coordinates through the viewport transform alone.
  const viewport = useViewport()

  return (
    <div className="pointer-events-none absolute inset-0 overflow-hidden">
      {others.map((other) => {
        const cursor = other.presence.cursor
        if (!cursor) return null

        const x = cursor.x * viewport.zoom + viewport.x
        const y = cursor.y * viewport.zoom + viewport.y
        const color = other.info?.color ?? NODE_COLORS[0].text
        const name = other.info?.name ?? "Anonymous"

        return (
          <div
            key={other.connectionId}
            className="absolute z-50"
            style={{ left: x, top: y }}
          >
            <svg
              width="16"
              height="20"
              viewBox="0 0 16 20"
              fill="none"
              xmlns="http://www.w3.org/2000/svg"
            >
              <path
                d="M1 1L14 8.5L8 10.5L5.5 17L1 1Z"
                fill={color}
                stroke="white"
                strokeWidth="1.5"
                strokeLinejoin="round"
              />
            </svg>
            <div
              className={`mt-0.5 flex items-center gap-1 rounded px-1.5 py-0.5 text-xs font-medium ${inkFor(color) === "dark" ? "text-bg-base" : "text-white"}`}
              style={{ background: color, whiteSpace: "nowrap" }}
            >
              {other.presence.thinking && (
                <Loader2 className="h-2.5 w-2.5 animate-spin" />
              )}
              {name}
            </div>
          </div>
        )
      })}
    </div>
  )
}
