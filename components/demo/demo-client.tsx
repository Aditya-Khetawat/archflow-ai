"use client"

import { ExportMenu } from "@/components/editor/export-menu"
import Link from "next/link"
import { LiveblocksProvider, RoomProvider, useStorage } from "@liveblocks/react"
import { LiveMap, LiveObject } from "@liveblocks/client"
import { Bot, Eye } from "lucide-react"
import { BrandMark } from "@/components/brand-mark"
import { CanvasRoom } from "@/components/editor/canvas/canvas-room"

interface DemoClientProps {
  roomId: string
  projectName: string
}

export function DemoClient({ roomId, projectName }: DemoClientProps) {
  return (
    <LiveblocksProvider
      authEndpoint={async (room) => {
        const res = await fetch("/api/liveblocks-auth", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ room }),
        })
        return res.json()
      }}
    >
      <RoomProvider
        id={roomId}
        initialPresence={{ cursor: null, thinking: false }}
        initialStorage={() =>
          new LiveObject({
            flow: new LiveObject({ nodes: new LiveMap(), edges: new LiveMap() }),
            chat: new LiveMap(),
            architect: new LiveMap(),
          })
        }
      >
        <div className="flex h-dvh flex-col bg-bg-base">
          <header className="flex h-14 shrink-0 items-center justify-between gap-3 border-b border-border-default px-4">
            <div className="flex min-w-0 items-center gap-3 sm:gap-4">
              <BrandMark compact />
              <span className="hidden h-4 w-px bg-border-default sm:block" />
              <span className="hidden truncate text-sm text-text-secondary sm:block">{projectName}</span>
              <span className="flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full border border-border-default px-2.5 py-1 text-xs text-text-muted">
                <Eye className="h-3 w-3" aria-hidden="true" />
                Read-only demo
              </span>
            </div>
            <nav className="flex shrink-0 items-center gap-2">
              <div className="hidden sm:block">
                <ExportMenu projectName={projectName} />
              </div>
              <Link href="/sign-in" className="hidden rounded-lg px-3 py-1.5 text-sm text-text-secondary transition-colors hover:text-text-primary sm:block">
                Sign in
              </Link>
              <Link href="/sign-up" className="rounded-lg bg-accent-primary px-3 py-1.5 text-sm font-medium text-bg-base transition-opacity hover:opacity-90">
                Create your own
              </Link>
            </nav>
          </header>

          <div className="flex min-h-0 flex-1">
            <main className="relative min-w-0 flex-1">
              <CanvasRoom projectId={roomId} readOnly />
            </main>
            <DesignConversation />
          </div>
        </div>
      </RoomProvider>
    </LiveblocksProvider>
  )
}

/** The AI architect conversation that produced the diagram, shown read-only. */
function DesignConversation() {
  const messages = useStorage((root) =>
    Object.values(root.architect ?? {}).sort((a, b) => a.createdAt - b.createdAt)
  )
  if (!messages || messages.length === 0) return null

  return (
    <aside className="hidden w-80 shrink-0 flex-col border-l border-border-default bg-bg-surface lg:flex">
      <div className="border-b border-border-default px-5 py-4">
        <h2 className="text-sm font-medium text-text-primary">How this was designed</h2>
        <p className="mt-0.5 text-xs text-text-muted">The prompts the AI architect turned into this diagram.</p>
      </div>
      <ol tabIndex={0} aria-label="Design conversation" className="flex flex-1 flex-col gap-3 overflow-y-auto px-4 py-4 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-accent-wood">
        {messages.map((m) =>
          m.role === "user" ? (
            <li key={m.createdAt} className="ml-6 rounded-lg rounded-br-sm bg-bg-elevated px-3.5 py-2.5 text-sm text-text-primary">
              {m.content}
            </li>
          ) : (
            <li key={m.createdAt} className="flex gap-2">
              <span className="mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-md border border-border-default bg-bg-base">
                <Bot className="h-3 w-3 text-text-muted" aria-hidden="true" />
              </span>
              <p className="text-sm leading-relaxed text-text-secondary">{m.content}</p>
            </li>
          )
        )}
      </ol>
      {/* pb-16 keeps the button clear of the Liveblocks badge pinned to the bottom right. */}
      <div className="border-t border-border-default p-4 pb-16">
        <Link href="/sign-up" className="block rounded-md bg-accent-primary px-4 py-2.5 text-center text-sm font-semibold text-bg-base shadow-[var(--shadow-block)] transition-colors hover:bg-accent-primary/90">
          Design your own system
        </Link>
      </div>
    </aside>
  )
}
