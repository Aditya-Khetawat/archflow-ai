"use client"

/** A safe file name from a project name ("My API v2" → "my-api-v2"). */
export function fileSlug(name: string) {
  return name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "") || "diagram"
}

export function saveBlob(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob)
  const link = document.createElement("a")
  link.href = url
  link.download = filename
  document.body.appendChild(link)
  link.click()
  link.remove()
  setTimeout(() => URL.revokeObjectURL(url), 1_000)
}

/** Browsers cap canvas size; stay well under it for very large diagrams. */
const MAX_PNG_SIDE = 8_192

/** Renders an SVG string to a PNG at `scale`× its own size (2× for sharp text). */
export async function svgToPng(svg: string, scale = 2): Promise<Blob> {
  const width = Number(/\bwidth="(\d+)"/.exec(svg)?.[1] ?? 0)
  const height = Number(/\bheight="(\d+)"/.exec(svg)?.[1] ?? 0)
  const factor = Math.min(scale, MAX_PNG_SIDE / Math.max(width, height, 1))

  const url = URL.createObjectURL(new Blob([svg], { type: "image/svg+xml" }))
  try {
    const image = new Image()
    image.src = url
    await image.decode()
    const canvas = document.createElement("canvas")
    canvas.width = Math.max(1, Math.round(width * factor))
    canvas.height = Math.max(1, Math.round(height * factor))
    const context = canvas.getContext("2d")
    if (!context) throw new Error("Canvas is not available")
    context.scale(factor, factor)
    context.drawImage(image, 0, 0, width, height)
    return await new Promise<Blob>((resolve, reject) =>
      canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error("PNG encoding failed"))), "image/png")
    )
  } finally {
    URL.revokeObjectURL(url)
  }
}
