import { loadAccessibleSpec } from "@/lib/specs"

export async function GET(
  _request: Request,
  ctx: { params: Promise<{ projectId: string; specId: string }> }
) {
  const { projectId, specId } = await ctx.params
  const spec = await loadAccessibleSpec(projectId, specId)
  if (!spec.ok) return spec.response

  return new Response(spec.markdown, {
    headers: {
      "Content-Type": "text/markdown; charset=utf-8",
      "Content-Disposition": `attachment; filename="${spec.filename}"`,
    },
  })
}
