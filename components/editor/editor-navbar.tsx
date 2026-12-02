"use client"

import { History, LayoutTemplate, PanelLeftClose, PanelLeftOpen, Share2, Sparkles } from "lucide-react"
import { UserButton } from "@clerk/nextjs"
import Link from "next/link"
import { BrandGlyph } from "@/components/brand-mark"
import { Button } from "@/components/ui/button"

interface EditorNavbarProps {
  isOpen: boolean
  onToggle: () => void
  projectName?: string
  isAiSidebarOpen?: boolean
  onToggleAiSidebar?: () => void
  onOpenShareDialog?: () => void
  onOpenTemplates?: () => void
  isHistoryOpen?: boolean
  onToggleHistory?: () => void
  /** Rendered before the workspace actions, e.g. the sync indicator. */
  status?: React.ReactNode
  /** Export menu, rendered before Templates. */
  exportMenu?: React.ReactNode
}

export function EditorNavbar({
  isOpen,
  onToggle,
  projectName,
  isAiSidebarOpen = false,
  onToggleAiSidebar,
  onOpenShareDialog,
  onOpenTemplates,
  isHistoryOpen = false,
  onToggleHistory,
  status,
  exportMenu,
}: EditorNavbarProps) {
  return (
    <header className="flex h-12 shrink-0 items-center justify-between border-b border-border-default bg-bg-surface px-3">
      <div className="flex min-w-0 items-center gap-3">
        <Button variant="ghost" size="icon" onClick={onToggle}>
          {isOpen ? (
            <PanelLeftClose className="h-5 w-5" />
          ) : (
            <PanelLeftOpen className="h-5 w-5" />
          )}
          <span className="sr-only">Toggle sidebar</span>
        </Button>
        <Link href="/editor" aria-label="All projects" className="hidden rounded-md sm:block">
          <BrandGlyph className="h-6 w-6" />
        </Link>

        {projectName ? (
          <div className="min-w-0">
            <p className="truncate font-display text-sm font-semibold text-text-primary">{projectName}</p>
            <p className="hidden text-xs text-text-faint sm:block">Workspace</p>
          </div>
        ) : null}
      </div>

      <div className="flex shrink-0 items-center gap-1.5 sm:gap-2">
        {onToggleAiSidebar ? (
          <>
            {status}
            {exportMenu}
            {onOpenTemplates ? (
              <Button
                variant="outline"
                size="sm"
                className="gap-2"
                aria-label="Templates"
                onClick={onOpenTemplates}
              >
                <LayoutTemplate className="h-4 w-4" />
                <span className="hidden sm:inline">Templates</span>
              </Button>
            ) : null}
            {onToggleHistory ? (
              <Button
                variant={isHistoryOpen ? "default" : "outline"}
                size="sm"
                className="gap-2"
                aria-label="History"
                aria-pressed={isHistoryOpen}
                onClick={onToggleHistory}
              >
                <History className="h-4 w-4" />
                <span className="hidden sm:inline">History</span>
              </Button>
            ) : null}
            {onOpenShareDialog ? (
              <Button
                variant="outline"
                size="sm"
                className="gap-2"
                aria-label="Share"
                onClick={onOpenShareDialog}
              >
                <Share2 className="h-4 w-4" />
                <span className="hidden sm:inline">Share</span>
              </Button>
            ) : null}
            <Button
              variant={isAiSidebarOpen ? "default" : "outline"}
              size="sm"
              className="gap-2"
              aria-label="AI"
              aria-pressed={isAiSidebarOpen}
              onClick={onToggleAiSidebar}
            >
              <Sparkles className="h-4 w-4" />
              <span className="hidden sm:inline">AI</span>
            </Button>
          </>
        ) : null}

        {!onToggleAiSidebar ? <UserButton /> : null}
      </div>
    </header>
  )
}
