import { BoardLoader } from "@/components/board-loader"

/** Instant feedback while any page renders on the server (every page is per-request: see proxy.ts). */
export default function Loading() {
  return (
    <main className="flex min-h-dvh flex-1">
      <BoardLoader label="Loading…" />
    </main>
  )
}
