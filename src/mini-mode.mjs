export function cycleVoiceEffectMode(currentMode, direction, modes) {
  if (!Array.isArray(modes) || modes.length === 0) return currentMode
  const currentIndex = modes.indexOf(currentMode)
  const safeIndex = currentIndex < 0 ? 0 : currentIndex
  const step = direction < 0 ? -1 : 1
  return modes[(safeIndex + step + modes.length) % modes.length]
}

export function getMiniMeterPercent(db) {
  if (!Number.isFinite(db)) return 0
  return Math.round(Math.max(0, Math.min(100, ((db + 60) / 60) * 100)))
}
