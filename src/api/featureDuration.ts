/** Reject preview-length media when the catalog provides a substantially longer runtime. */
export function isShortClip(seconds: number, minutes?: number | null) {
  return Boolean(minutes && minutes > 0 && Number.isFinite(seconds) && seconds > 0 && seconds < Math.min(12 * 60, minutes * 60 * 0.4));
}
