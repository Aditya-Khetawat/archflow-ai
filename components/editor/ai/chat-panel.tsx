"use client"

import { useViewOnly, ViewOnlyNote } from "@/components/editor/view-only"
import { useEffect, useRef, useState } from "react"
import { useMutation, useRoom, useSelf, useStorage } from "@liveblocks/react"
import { MessageSquare } from "lucide-react"
import { ScrollArea } from "@/components/ui/scroll-area"
import { cn } from "@/lib/utils"
import { MessageInput } from "@/components/editor/ai/message-input"
import { appendMessageToRoot } from "@/lib/room-messages"

const MAX_MESSAGE_CHARS = 2000

function formatTime(createdAt: number) {
  return new Date(createdAt).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })
}

export function ChatPanel() {
  const viewOnly = useViewOnly()
  const [input, setInput] = useState("")
  const [error, setError] = useState<string | null>(null)
  const scrollRef = useRef<HTMLDivElement>(null)
  const self = useSelf()
  const room = useRoom()

  const messages = useStorage((root) =>
    Object.entries(root.chat ?? {})
      .map(([id, m]) => ({ id, ...m }))
      .sort((a, b) => a.createdAt - b.createdAt)
  )

  useEffect(() => {
    scrollRef.current?.scrollTo({ top: scrollRef.current.scrollHeight })
  }, [messages?.length])

  const addMessage = useMutation(({ storage, self }, content: string) => {
    appendMessageToRoot(storage as unknown as Parameters<typeof appendMessageToRoot>[0], "chat", {
      sender: self.info.name,
      senderId: self.id,
      role: "user",
      content,
      createdAt: Date.now(),
    })
  }, [])

  const send = () => {
    const content = input.trim().slice(0, MAX_MESSAGE_CHARS)
    if (!content) return
    try {
      // Kept out of the undo stack, so Ctrl+Z on the canvas never removes chat.
      room.history.disable(() => addMessage(content))
      setInput("")
      setError(null)
    } catch {
      setError("Message not sent. Please try again.")
    }
  }

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <ScrollArea className="min-h-0 flex-1" ref={scrollRef}>
        <div className="px-4 pb-2 pt-3">
          {!messages || messages.length === 0 ? (
            <div className="flex flex-col items-center gap-4 py-8 text-center">
              <div className="flex h-10 w-10 items-center justify-center rounded-2xl bg-bg-subtle">
                <MessageSquare className="h-5 w-5 text-text-muted" />
              </div>
              <div>
                <p className="text-sm font-medium text-text-primary">Team chat</p>
                <p className="mt-1 text-xs leading-5 text-text-muted">Messages here are shared with everyone on this project.</p>
              </div>
            </div>
          ) : (
            <ol className="flex flex-col gap-3 pb-2">
              {messages.map((m) => {
                const isMe = m.senderId ? m.senderId === self?.id : m.sender === self?.info?.name
                return (
                  <li key={m.id} className={cn("flex flex-col gap-0.5", isMe ? "items-end" : "items-start")}>
                    <div className={cn("flex items-center gap-1.5 text-[10px] text-text-faint", isMe && "flex-row-reverse")}>
                      <span className="font-medium text-text-muted">{isMe ? "You" : m.sender}</span>
                      <span>{formatTime(m.createdAt)}</span>
                    </div>
                    <p
                      className={cn(
                        "max-w-[85%] rounded-2xl px-3 py-2 text-xs",
                        isMe
                          ? "rounded-br-sm bg-accent-chat font-medium text-bg-base"
                          : "rounded-bl-sm border border-border-subtle bg-bg-elevated text-text-primary"
                      )}
                    >
                      {m.content}
                    </p>
                  </li>
                )
              })}
            </ol>
          )}
        </div>
      </ScrollArea>

      {error && (
        <p role="alert" className="mx-3 mb-2 rounded-lg border border-state-error/30 bg-state-error/10 px-3 py-2 text-xs text-state-error">
          {error}
        </p>
      )}

      {viewOnly ? (
        <ViewOnlyNote />
      ) : (
        <MessageInput value={input} onChange={setInput} onSubmit={send} placeholder="Message your team…" />
      )}
    </div>
  )
}
