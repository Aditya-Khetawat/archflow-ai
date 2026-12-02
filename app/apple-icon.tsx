import { ImageResponse } from "next/og"

export const size = { width: 180, height: 180 }
export const contentType = "image/png"

/** Home-screen icon: the museum-board block on the graphite mat (iOS adds the rounded corners). */
export default function AppleIcon() {
  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          background: "#0e100f",
        }}
      >
        <svg width="124" height="124" viewBox="0 0 32 32">
          <path d="M6 9 L19 9 L26 16 L26 27 L6 27 Z" fill="black" fillOpacity="0.55" transform="translate(1.5 1.5)" />
          <path d="M5 7 L19 7 L26 14 L26 25 L5 25 Z" fill="#eeeae1" />
          <path d="M19 7 L19 14 L26 14 Z" fill="#c9a774" />
        </svg>
      </div>
    ),
    size
  )
}
