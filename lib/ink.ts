const DARK_INK = [14, 16, 15] // --color-bg-base
const LIGHT_INK = [255, 255, 255]

function parseHex(color: string): number[] | null {
  const m = /^#?([0-9a-f]{6})$/i.exec(color.trim())
  if (!m) return null
  const n = parseInt(m[1], 16)
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255]
}

/** WCAG relative luminance of an sRGB colour. */
function luminance([r, g, b]: number[]) {
  const lin = (c: number) => {
    const s = c / 255
    return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4
  }
  return 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b)
}

function ratio(a: number[], b: number[]) {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x)
  return (hi + 0.05) / (lo + 0.05)
}

/** WCAG contrast ratio between two #rrggbb colours (1 if either can't be read). */
export function contrastRatio(a: string, b: string) {
  const [pa, pb] = [parseHex(a), parseHex(b)]
  return pa && pb ? ratio(pa, pb) : 1
}

/**
 * Which ink reads best on a user's colour (avatars, cursor name tags): dark on the
 * light cursor palette, light on darker colours such as the AI's.
 */
export function inkFor(background: string): "dark" | "light" {
  const bg = parseHex(background)
  if (!bg) return "light"
  return ratio(bg, DARK_INK) >= ratio(bg, LIGHT_INK) ? "dark" : "light"
}
