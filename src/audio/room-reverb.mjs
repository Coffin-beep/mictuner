const clamp = (value, min, max) => Math.max(min, Math.min(max, value))

export function getRoomReverbParameters(roomSize, fallback = 56) {
  const normalizedFallback = Number.isFinite(fallback) ? clamp(fallback, 0, 100) : 56
  const size = Number.isFinite(roomSize) ? clamp(roomSize, 0, 100) : normalizedFallback
  const sizeRatio = size / 100

  return {
    roomSize: size,
    delayScale: 0.72 + sizeRatio * 0.56,
    feedbackGain: 0.14 + sizeRatio * 0.46,
    dampingHz: 8_000 - sizeRatio * 4_000,
  }
}
