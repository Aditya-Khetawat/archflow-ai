"use client"

import ReactMarkdown, { type Components } from "react-markdown"
import remarkGfm from "remark-gfm"
import { cn } from "@/lib/utils"

// Specs use GitHub tables; wide ones scroll inside the preview instead of overflowing it.
const components: Components = {
  table: ({ children }) => (
    <div className="mb-3 overflow-x-auto rounded-lg border border-border-subtle">
      <table>{children}</table>
    </div>
  ),
}

/** Loaded on demand (next/dynamic) so react-markdown isn't in the editor's initial bundle. */
export default function SpecMarkdown({ markdown }: { markdown: string }) {
  return (
    <div
      className={cn(
        "text-sm leading-relaxed text-text-secondary",
        "[&_h1]:mb-3 [&_h1]:mt-0 [&_h1]:text-base [&_h1]:font-bold [&_h1]:text-text-primary",
        "[&_h2]:mb-2 [&_h2]:mt-4 [&_h2]:text-sm [&_h2]:font-semibold [&_h2]:text-text-primary",
        "[&_h3]:mb-1.5 [&_h3]:mt-3 [&_h3]:text-xs [&_h3]:font-semibold [&_h3]:text-text-secondary",
        "[&_p]:mb-2 [&_p]:leading-relaxed",
        "[&_ul]:mb-2 [&_ul]:list-disc [&_ul]:pl-4",
        "[&_ol]:mb-2 [&_ol]:list-decimal [&_ol]:pl-4",
        "[&_li]:mb-1",
        "[&_code]:rounded [&_code]:bg-bg-subtle [&_code]:px-1 [&_code]:py-0.5 [&_code]:font-mono [&_code]:text-xs [&_code]:text-text-primary",
        "[&_pre]:mb-2 [&_pre]:overflow-x-auto [&_pre]:rounded-xl [&_pre]:bg-bg-subtle [&_pre]:p-3",
        "[&_pre_code]:bg-transparent [&_pre_code]:p-0",
        "[&_strong]:font-semibold [&_strong]:text-text-primary",
        "[&_blockquote]:border-l-2 [&_blockquote]:border-border-subtle [&_blockquote]:pl-3 [&_blockquote]:italic [&_blockquote]:text-text-muted",
        "[&_table]:w-full [&_table]:border-collapse [&_table]:text-xs",
        "[&_th]:border-b [&_th]:border-border-default [&_th]:px-3 [&_th]:py-2 [&_th]:text-left [&_th]:font-semibold [&_th]:text-text-primary",
        "[&_td]:border-t [&_td]:border-border-subtle [&_td]:px-3 [&_td]:py-2 [&_td]:align-top"
      )}
    >
      <ReactMarkdown remarkPlugins={[remarkGfm]} components={components}>
        {markdown}
      </ReactMarkdown>
    </div>
  )
}
