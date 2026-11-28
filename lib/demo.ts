/**
 * The public demo is one designated project that anyone can view read-only.
 * It is disabled unless DEMO_PROJECT_ID is set.
 */
export function getDemoProjectId(): string | null {
  return process.env.DEMO_PROJECT_ID?.trim() || null
}

export function isDemoRoom(roomId: string): boolean {
  const demoId = getDemoProjectId()
  return demoId !== null && roomId === demoId
}
