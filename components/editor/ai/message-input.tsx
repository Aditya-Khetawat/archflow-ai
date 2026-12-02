"use client"

import { useRef } from "react"
import { Loader2, Send } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Textarea } from "@/components/ui/textarea"

interface MessageInputProps {
  value: string
  onChange: (value: string) => void
  onSubmit: () => void
  placeholder: string
  busy?: boolean
  busyLabel?: string
  accent?: "ai" | "chat"
}

const MIN_HEIGHT = 72
const MAX_HEIGHT = 160

/** Auto-growing textarea; Enter sends, Shift+Enter adds a line. */
export function MessageInput({ value, onChange, onSubmit, placeholder, busy = false, busyLabel = "Sending…", accent = "chat" }: MessageInputProps) {
  const ref = useRef<HTMLTextAreaElement>(null)
  const canSend = value.trim().length > 0 && !busy

  const resize = () => {
    const ta = ref.current
    if (!ta) return
    ta.style.height = `${MIN_HEIGHT}px`
    ta.style.height = `${Math.min(ta.scrollHeight, MAX_HEIGHT)}px`
  }

  const submit = () => {
    if (!canSend) return
    onSubmit()
    if (ref.current) ref.current.style.height = `${MIN_HEIGHT}px`
  }

  return (
    <div className="shrink-0 border-t border-border-default p-3">
      <div className="flex flex-col gap-2 rounded-2xl border border-border-subtle bg-bg-elevated p-3">
        <Textarea
          ref={ref}
          value={value}
          onChange={(e) => {
            onChange(e.target.value)
            resize()
          }}
          onKeyDown={(e) => {
            if (e.key === "Enter" && !e.shiftKey) {
              e.preventDefault()
              submit()
            }
          }}
          placeholder={placeholder}
          disabled={busy}
          aria-label={placeholder}
          style={{ height: MIN_HEIGHT, maxHeight: MAX_HEIGHT }}
          className="resize-none overflow-y-auto border-0 bg-transparent p-0 text-sm text-text-primary shadow-none placeholder:text-text-faint focus-visible:ring-0 focus-visible:ring-offset-0 disabled:opacity-50"
        />
        <div className="flex items-center justify-between">
          <span className="text-[10px] text-text-faint">Shift+Enter for a new line</span>
          <Button
            size="sm"
            onClick={submit}
            disabled={!canSend}
            className={
              accent === "ai"
                ? "h-7 gap-1.5 rounded-lg bg-accent-chat px-3 text-xs text-bg-base hover:opacity-90 disabled:bg-accent-ai disabled:opacity-40"
                : "h-7 gap-1.5 rounded-lg bg-accent-ai px-3 text-xs text-white hover:bg-accent-ai/80 disabled:opacity-40"
            }
          >
            {busy ? <Loader2 className="h-3 w-3 animate-spin" /> : <Send className="h-3 w-3" />}
            {busy ? busyLabel : "Send"}
          </Button>
        </div>
      </div>
    </div>
  )
}
