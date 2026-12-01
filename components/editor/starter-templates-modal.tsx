"use client"

import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from "@/components/ui/dialog"
import { Button } from "@/components/ui/button"
import { Download } from "lucide-react"
import { CANVAS_TEMPLATES, type CanvasTemplate } from "@/components/editor/starter-templates"
import { FlowPreview } from "@/components/editor/flow-preview"
import { MermaidImport } from "@/components/editor/mermaid-import"

interface StarterTemplatesModalProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  onImport: (template: CanvasTemplate) => void
}

export function StarterTemplatesModal({
  open,
  onOpenChange,
  onImport,
}: StarterTemplatesModalProps) {
  function handleImport(template: CanvasTemplate) {
    onImport(template)
    onOpenChange(false)
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[92dvh] max-w-[min(1520px,95vw)]! grid-rows-[auto_minmax(0,1fr)] gap-0 p-0">
        <DialogHeader className="border-b border-border-default px-10 py-7">
          <DialogTitle className="text-xl">Import Template</DialogTitle>
          <DialogDescription>
            Choose a starter template to pre-populate your canvas. It replaces what&apos;s on the canvas now; undo
            with <kbd className="rounded border border-border-default bg-bg-elevated px-1 py-0.5 font-mono text-[11px] text-text-muted">Ctrl+Z</kbd>{" "}
            (<kbd className="rounded border border-border-default bg-bg-elevated px-1 py-0.5 font-mono text-[11px] text-text-muted">⌘Z</kbd> on Mac).
          </DialogDescription>
        </DialogHeader>

        <div className="overflow-y-auto px-10 py-8">
          <div className="grid grid-cols-3 gap-8">
            {CANVAS_TEMPLATES.map((template) => (
              <div
                key={template.id}
                className="flex flex-col overflow-hidden rounded-2xl border border-border-default bg-bg-elevated transition-colors hover:border-border-subtle"
              >
                {/* Preview */}
                <div className="bg-bg-base px-5 pt-5 pb-4">
                  <FlowPreview nodes={template.nodes} edges={template.edges} idPrefix={template.id} />
                </div>

                {/* Card body */}
                <div className="flex flex-1 flex-col gap-4 border-t border-border-default p-5">
                  <div>
                    <p className="text-base font-semibold text-text-primary">{template.name}</p>
                    <p className="mt-1.5 text-sm leading-relaxed text-text-muted">
                      {template.description}
                    </p>
                  </div>
                  <Button
                    size="sm"
                    variant="outline"
                    className="mt-auto w-full gap-2"
                    onClick={() => handleImport(template)}
                    aria-label={`Import ${template.name} template`}
                  >
                    <Download className="h-3.5 w-3.5" />
                    Import
                  </Button>
                </div>
              </div>
            ))}
          </div>
          <MermaidImport onImport={handleImport} />
        </div>
      </DialogContent>
    </Dialog>
  )
}
