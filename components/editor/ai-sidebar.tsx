"use client"

import { useState } from "react"
import { Bot, X } from "lucide-react"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { cn } from "@/lib/utils"
import { ArchitectPanel } from "@/components/editor/ai/architect-panel"
import { ChatPanel } from "@/components/editor/ai/chat-panel"
import { SpecsPanel } from "@/components/editor/ai/specs-panel"

interface AiSidebarProps {
  isOpen: boolean
  onClose: () => void
  roomId: string
  projectId: string
}

const TAB_CLASS =
  "rounded-lg px-3 py-1.5 text-xs font-medium data-active:bg-accent-ai data-active:text-white data-active:shadow-none"

export function AiSidebar({ isOpen, onClose, roomId, projectId }: AiSidebarProps) {
  const [tab, setTab] = useState("architect")

  return (
    <aside
      aria-label="AI workspace"
      className={cn(
        "fixed z-40 flex flex-col overflow-hidden rounded-xl border border-border-subtle bg-bg-surface shadow-[var(--shadow-panel)] transition-transform duration-200 inset-x-2 bottom-14 h-[70dvh] md:inset-x-auto md:inset-y-3 md:bottom-14 md:right-3 md:top-15 md:h-auto md:w-84",
        isOpen ? "translate-x-0 translate-y-0" : "pointer-events-none translate-y-[calc(100%+5rem)] md:translate-y-0 md:translate-x-[calc(100%+1rem)]"
      )}
      inert={!isOpen}
    >
      <div aria-hidden="true" className="mx-auto mt-2 h-1 w-10 shrink-0 rounded-full bg-border-default md:hidden" />
      <div className="flex shrink-0 items-center gap-3 border-b border-border-default px-5 py-4">
        <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-accent-ai/15">
          <Bot className="h-4 w-4 text-accent-ai-text" />
        </div>
        <div className="min-w-0 flex-1">
          <p className="text-sm font-medium text-text-primary">AI Workspace</p>
          <p className="text-xs text-text-muted">Collaborate with ArchFlow AI</p>
        </div>
        <button
          onClick={onClose}
          aria-label="Close AI workspace"
          className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg text-text-muted transition-colors hover:bg-bg-subtle hover:text-text-primary"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      <Tabs value={tab} onValueChange={(value) => setTab(String(value))} className="flex min-h-0 flex-1 flex-col overflow-hidden">
        <TabsList className="mx-4 mt-3 h-auto shrink-0 rounded-xl bg-bg-subtle p-1">
          <TabsTrigger value="architect" className={TAB_CLASS}>
            AI Architect
          </TabsTrigger>
          <TabsTrigger value="chat" className={TAB_CLASS}>
            Chat
          </TabsTrigger>
          <TabsTrigger value="specs" className={TAB_CLASS}>
            Specs
          </TabsTrigger>
        </TabsList>

        <TabsContent value="architect" className="flex min-h-0 flex-1 flex-col overflow-hidden">
          <ArchitectPanel roomId={roomId} projectId={projectId} />
        </TabsContent>
        <TabsContent value="chat" className="flex min-h-0 flex-1 flex-col overflow-hidden">
          <ChatPanel />
        </TabsContent>
        <TabsContent value="specs" className="flex min-h-0 flex-1 flex-col overflow-hidden">
          <SpecsPanel projectId={projectId} roomId={roomId} isVisible={isOpen && tab === "specs"} />
        </TabsContent>
      </Tabs>
    </aside>
  )
}
