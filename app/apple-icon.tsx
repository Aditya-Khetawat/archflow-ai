import { ImageResponse } from "next/og"

export const size = { width: 180, height: 180 }
export const contentType = "image/png"

/** Home-screen icon: the brand mark on its own (iOS adds the rounded corners). */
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
          background: "#00c8d4",
        }}
      >
        <svg width="112" height="112" viewBox="13 13 38 38">
          <path d="M32 13 L48.5 51 H40.6 L37.2 42.6 H26.8 L23.4 51 H15.5 Z M29.4 36.2 H34.6 L32 29.6 Z" fill="#080809" />
        </svg>
      </div>
    ),
    size
  )
}
