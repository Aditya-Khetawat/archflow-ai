type Level = "info" | "warn" | "error"
type Fields = Record<string, unknown>

const sinks: Record<Level, (line: string) => void> = {
  info: (line) => console.log(line),
  warn: (line) => console.warn(line),
  error: (line) => console.error(line),
}

function serialise(value: unknown): unknown {
  if (value instanceof Error) {
    return { name: value.name, message: value.message, stack: value.stack?.split("\n").slice(0, 6).join("\n") }
  }
  return value
}

function write(level: Level, msg: string, fields: Fields = {}) {
  const entry: Fields = { level, msg, time: new Date().toISOString() }
  for (const [key, value] of Object.entries(fields)) entry[key] = serialise(value)

  let line: string
  try {
    line = JSON.stringify(entry)
  } catch {
    line = JSON.stringify({ level, msg, time: entry.time, note: "context could not be serialised" })
  }
  sinks[level](line)
}

/**
 * Structured server logs: one JSON object per line, so Vercel and Trigger.dev log
 * search can filter by level and fields (projectId, runId, ...).
 */
export const logger = {
  info: (msg: string, fields?: Fields) => write("info", msg, fields),
  warn: (msg: string, fields?: Fields) => write("warn", msg, fields),
  error: (msg: string, fields?: Fields) => write("error", msg, fields),
}
