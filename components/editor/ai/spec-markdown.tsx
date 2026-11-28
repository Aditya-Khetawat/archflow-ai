"use client"

import ReactMarkdown from "react-markdown"
import { cn } from "@/lib/utils"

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
        "[&_code]:rounded [&_code]:bg-bg-subtle [&_code]:px-1 [&_code]:py-0.5 [&_code]:font-mono [&_code]:text-xs [&_code]:text-accent-ai-text",
        "[&_pre]:mb-2 [&_pre]:overflow-x-auto [&_pre]:rounded-xl [&_pre]:bg-bg-subtle [&_pre]:p-3",
        "[&_pre_code]:bg-transparent [&_pre_code]:p-0",
        "[&_strong]:font-semibold [&_strong]:text-text-primary",
        "[&_blockquote]:border-l-2 [&_blockquote]:border-border-subtle [&_blockquote]:pl-3 [&_blockquote]:italic [&_blockquote]:text-text-muted"
      )}
    >
      <ReactMarkdown>{markdown}</ReactMarkdown>
    </div>
  )
}
