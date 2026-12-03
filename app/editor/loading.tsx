import { BrandGlyph } from "@/components/brand-mark"
import { BoardLoader } from "@/components/board-loader"
import { Skeleton } from "@/components/ui/skeleton"

/** Shown instantly while a project (or the editor home) renders: the workspace frame, then the board. */
export default function EditorLoading() {
  return (
    <div className="flex h-screen flex-col bg-bg-base">
      <header className="flex h-12 shrink-0 items-center justify-between border-b border-border-default bg-bg-surface px-3">
        <div className="flex items-center gap-3">
          <Skeleton className="h-7 w-7 rounded-md" />
          <BrandGlyph className="hidden h-6 w-6 sm:block" />
          <Skeleton className="h-4 w-32" />
        </div>
        <div className="flex items-center gap-2">
          <Skeleton className="h-7 w-16 rounded-md" />
          <Skeleton className="hidden h-7 w-20 rounded-md sm:block" />
          <Skeleton className="hidden h-7 w-16 rounded-md sm:block" />
        </div>
      </header>
      <main className="min-h-0 flex-1">
        <BoardLoader label="Opening your board…" />
      </main>
    </div>
  )
}
