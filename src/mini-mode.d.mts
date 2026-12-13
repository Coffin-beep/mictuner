import type { VoiceEffectMode } from './audio/types'

export function cycleVoiceEffectMode(
  currentMode: VoiceEffectMode,
  direction: -1 | 1,
  modes: readonly VoiceEffectMode[],
): VoiceEffectMode
export function getMiniMeterPercent(db: number): number
