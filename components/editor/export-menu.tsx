"use client"

import { useState } from "react"
import { Menu } from "@base-ui/react/menu"
import { useRoom, useStorage } from "@liveblocks/react"
import { Check, Download } from "lucide-react"
import { Button } from "@/components/ui/button"
import { toMermaid } from "@/lib/diagram-io/mermaid"
import { toSvg } from "@/lib/diagram-io/svg"
import { fileSlug, saveBlob, svgToPng } from "@/lib/diagram-io/download"
import type { DiagramEdge, DiagramNode } from "@/lib/diagram-io/types"

const ITEM_CLASS =
  "flex cursor-default select-none items-center rounded-lg px-2.5 py-1.5 text-sm text-text-primary outline-none data-disabled:opacity-40 data-highlighted:bg-bg-subtle"

/** Downloads or copies the current canvas as PNG, SVG or Mermaid. Works on read-only canvases too. */
export function ExportMenu({ projectName }: { projectName: string }) {
  const room = useRoom()
  const isEmpty = useStorage((root) => Object.keys(root.flow.nodes).length === 0) ?? false
  const [copied, setCopied] = useState(false)
  const [failed, setFailed] = useState(false)
  const base = fileSlug(projectName)

  // Read at click time rather than subscribing, so editing doesn't re-render the toolbar.
  function currentDiagram(): { nodes: DiagramNode[]; edges: DiagramEdge[] } {
    const flow = room.getStorageSnapshot()?.get("flow").toJSON() as
      | { nodes: Record<string, DiagramNode>; edges: Record<string, DiagramEdge> }
      | undefined
    return { nodes: Object.values(flow?.nodes ?? {}), edges: Object.values(flow?.edges ?? {}) }
  }

  async function run(action: () => Promise<void> | void) {
    setFailed(false)
    try {
      await action()
    } catch {
      setFailed(true)
      setTimeout(() => setFailed(false), 2_500)
    }
  }

  const exportSvg = () => {
    const { nodes, edges } = currentDiagram()
    saveBlob(new Blob([toSvg(nodes, edges)], { type: "image/svg+xml" }), `${base}.svg`)
  }
  const exportPng = async () => {
    const { nodes, edges } = currentDiagram()
    saveBlob(await svgToPng(toSvg(nodes, edges)), `${base}.png`)
  }
  const exportMermaid = () => {
    const { nodes, edges } = currentDiagram()
    saveBlob(new Blob([toMermaid(nodes, edges)], { type: "text/plain" }), `${base}.mmd`)
  }
  const copyMermaid = async () => {
    const { nodes, edges } = currentDiagram()
    await navigator.clipboard.writeText(toMermaid(nodes, edges))
    setCopied(true)
    setTimeout(() => setCopied(false), 1_500)
  }

  return (
    <Menu.Root>
      <Menu.Trigger
        render={<Button variant="outline" size="sm" className="gap-2" />}
        aria-label="Export"
      >
        {copied ? <Check className="h-4 w-4" /> : <Download className="h-4 w-4" />}
        <span className="hidden sm:inline">{copied ? "Copied" : failed ? "Export failed" : "Export"}</span>
      </Menu.Trigger>
      <Menu.Portal>
        <Menu.Positioner sideOffset={6} align="end" className="z-50">
          <Menu.Popup className="min-w-48 rounded-xl border border-border-default bg-bg-surface p-1 shadow-xl outline-none">
            <Menu.Item className={ITEM_CLASS} disabled={isEmpty} onClick={() => run(exportPng)}>
              Download PNG
            </Menu.Item>
            <Menu.Item className={ITEM_CLASS} disabled={isEmpty} onClick={() => run(exportSvg)}>
              Download SVG
            </Menu.Item>
            <Menu.Item className={ITEM_CLASS} disabled={isEmpty} onClick={() => run(exportMermaid)}>
              Download Mermaid
            </Menu.Item>
            <Menu.Item className={ITEM_CLASS} disabled={isEmpty} onClick={() => run(copyMermaid)}>
              Copy Mermaid
            </Menu.Item>
          </Menu.Popup>
        </Menu.Positioner>
      </Menu.Portal>
    </Menu.Root>
  )
}
