/** A safe file name from a project name ("My API v2" -> "my-api-v2"); "diagram" if nothing is left. */
export function fileSlug(name: string) {
  return name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "") || "diagram"
}
