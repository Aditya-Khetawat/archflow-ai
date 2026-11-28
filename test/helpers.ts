export function jsonRequest(url: string, body: unknown, method = "POST") {
  return new Request(`http://localhost${url}`, {
    method,
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  })
}

export const OWNER = { userId: "user_owner", primaryEmailAddress: "owner@example.com" }
export const STRANGER = { userId: "user_stranger", primaryEmailAddress: "stranger@example.com" }
export const SIGNED_OUT = { userId: null, primaryEmailAddress: null }

export function project(id: string, ownerId = OWNER.userId) {
  return {
    id,
    ownerId,
    name: "Test",
    description: null,
    status: "DRAFT",
    canvasBlobUrl: null,
    createdAt: new Date(),
    updatedAt: new Date(),
  }
}
