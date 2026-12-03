import styles from "./board-loader.module.css"
import mat from "@/components/landing/landing.module.css"

/**
 * Loading state for anything board-shaped: route transitions and the realtime room
 * connecting. Fills its container with the ruled mat so the board appears in place.
 */
export function BoardLoader({ label, className = "" }: { label: string; className?: string }) {
  return (
    <div role="status" aria-live="polite" className={`flex h-full w-full flex-col items-center justify-center gap-4 ${mat.mat} ${className}`}>
      <div className={styles.blocks} aria-hidden="true">
        <span className={styles.block} />
        <span className={styles.block} />
        <span className={styles.block} />
      </div>
      <p className="text-sm text-text-muted">{label}</p>
    </div>
  )
}
