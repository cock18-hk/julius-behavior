export const SLOT_SEC = 10

export function ratePerHour(count: number, watchMin: number): number | null {
  if (!Number.isFinite(count) || count < 1) return null
  if (!Number.isFinite(watchMin) || watchMin <= 0) return null
  return Math.round((count / watchMin) * 60 * 10) / 10
}

export function partialInterval(durationSec: number | null, watchMin: number): { intervalSec: number; intervalPercent: number } | null {
  if (!Number.isFinite(watchMin) || watchMin <= 0) return null
  const slots = Math.ceil((watchMin * 60) / SLOT_SEC)
  if (slots < 1) return null
  const span = durationSec != null && durationSec > 0 ? durationSec : SLOT_SEC
  const hits = Math.min(slots, Math.max(1, Math.ceil(span / SLOT_SEC)))
  return { intervalSec: SLOT_SEC, intervalPercent: Math.round((hits / slots) * 100) }
}
