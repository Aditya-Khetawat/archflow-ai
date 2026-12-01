/** Reply timestamps come from the server; allow its clock to be this far behind the browser's. */
export const CLOCK_SKEW_MS = 30_000

export const SLOW_RUN_NOTICE = "This is taking longer than expected. Any result will still appear when the run finishes."

/**
 * Whether to show the "taking longer" notice: only while no AI reply has arrived since
 * the slow run started. The panel stops tracking a run after its timeout, so the reply
 * itself (not the run's completion event) is what clears the notice.
 */
export function slowRunNoticeVisible(slowRunStartedAt: number | null, latestReplyAt: number) {
  return slowRunStartedAt !== null && latestReplyAt < slowRunStartedAt - CLOCK_SKEW_MS
}
