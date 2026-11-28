import { schemaTask, metadata, logger } from "@trigger.dev/sdk/v3"
import { generateText } from "ai"
import { z } from "zod"
import { prisma } from "@/lib/prisma"
import { GEMINI_MAX_RETRIES, google, withGeminiFallback } from "@/lib/gemini"


const chatMessageSchema = z.object({
  role: z.enum(["user", "assistant"]),
  content: z.string(),
})

const nodeDataSchema = z
  .object({
    label: z.string().optional(),
    shape: z.string().optional(),
    color: z.string().optional(),
  })
  .passthrough()

const nodeSchema = z
  .object({
    id: z.string(),
    type: z.string().optional(),
    position: z.object({ x: z.number(), y: z.number() }).optional(),
    data: nodeDataSchema.optional(),
  })
  .passthrough()

const edgeSchema = z
  .object({
    id: z.string(),
    source: z.string(),
    target: z.string(),
    data: z.object({ label: z.string().optional() }).passthrough().optional(),
  })
  .passthrough()

const payloadSchema = z.object({
  projectId: z.string(),
  roomId: z.string(),
  chatHistory: z.array(chatMessageSchema),
  nodes: z.array(nodeSchema),
  edges: z.array(edgeSchema),
})

type Node = z.infer<typeof nodeSchema>
type Edge = z.infer<typeof edgeSchema>
type ChatMessage = z.infer<typeof chatMessageSchema>

function buildContext(nodes: Node[], edges: Edge[], chatHistory: ChatMessage[]): string {
  const nodeLines = nodes
    .map((n) => {
      const label = n.data?.label ?? n.id
      const shape = n.data?.shape ?? "rectangle"
      const pos = n.position ? ` at (${Math.round(n.position.x)}, ${Math.round(n.position.y)})` : ""
      return `- ${label} (id: ${n.id}, shape: ${shape}${pos})`
    })
    .join("\n")

  const edgeLines = edges
    .map((e) => {
      const label = e.data?.label ? ` [${e.data.label}]` : ""
      return `- ${e.source} → ${e.target}${label}`
    })
    .join("\n")

  const chatLines = chatHistory
    .map((m) => `${m.role === "user" ? "User" : "ArchFlow AI"}: ${m.content}`)
    .join("\n")

  return [
    "## Canvas Nodes",
    nodeLines || "(none)",
    "",
    "## Canvas Connections",
    edgeLines || "(none)",
    "",
    "## Chat History",
    chatLines || "(none)",
  ].join("\n")
}

const SYSTEM_PROMPT = `You are ArchFlow AI, a senior technical architect. Generate a comprehensive Markdown technical specification document based on the provided architecture canvas and conversation context.

Structure the spec as follows:
1. **Overview** — What the system does and its key goals
2. **Architecture** — High-level architecture description based on the canvas
3. **Components** — Each node/service with its role and responsibilities
4. **Data Flow** — How data and requests move through the system
5. **Technology Choices** — Suggested technologies that fit the architecture
6. **Key Considerations** — Scalability, security, and performance notes

Write in clear, professional technical language. Use Markdown headers, bullet points, and code blocks where appropriate. Be specific and actionable.`

type SpecPayload = z.infer<typeof payloadSchema>

/** Generates the spec and stores it in Postgres. Nothing is saved if generation fails. */
export async function createSpec(
  payload: SpecPayload,
  deps: { generate: (prompt: string) => Promise<string> }
): Promise<{ specId: string; length: number }> {
  const markdown = (await deps.generate(buildContext(payload.nodes, payload.edges, payload.chatHistory))).trim()
  if (!markdown) throw new Error("The model returned an empty spec.")

  const record = await prisma.projectSpec.create({
    data: { projectId: payload.projectId, content: markdown },
    select: { id: true },
  })
  return { specId: record.id, length: markdown.length }
}

export const generateSpec = schemaTask({
  id: "generate-spec",
  schema: payloadSchema,
  retry: { maxAttempts: 1 }, // model fallback happens inside withGeminiFallback
  run: async (payload) => {
    metadata.set("status", "generating")
    try {
      const { specId, length } = await createSpec(payload, {
        generate: async (prompt) => {
          const result = await withGeminiFallback(
            (model) =>
              generateText({
                model: google(model),
                maxRetries: GEMINI_MAX_RETRIES,
                system: SYSTEM_PROMPT,
                prompt,
                abortSignal: AbortSignal.timeout(60_000),
              }),
            "generate-spec"
          )
          return result.text
        },
      })
      metadata.set("status", "complete")
      metadata.set("specId", specId)
      logger.info("generate-spec completed", { projectId: payload.projectId, specId, length })
      return { specId }
    } catch (err) {
      logger.error("generate-spec failed", {
        projectId: payload.projectId,
        error: err instanceof Error ? err.message : String(err),
      })
      throw err
    }
  },
})
