import {
  DEFAULT_VOICE_SETTINGS,
  VOICE_EFFECT_MODES,
  type VoiceEffectMode,
  type VoiceSettings,
} from './types'

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value)

const boundedNumber = (value: unknown, min: number, max: number, fallback: number) =>
  typeof value === 'number' && Number.isFinite(value) ? Math.max(min, Math.min(max, value)) : fallback

export function normalizeVoiceSettings(value: unknown): VoiceSettings {
  const parsed = isRecord(value) ? value : {}
  const mode = VOICE_EFFECT_MODES.includes(parsed.mode as VoiceEffectMode)
    ? parsed.mode as VoiceEffectMode
    : DEFAULT_VOICE_SETTINGS.mode
  const pitchSemitones = boundedNumber(parsed.pitchSemitones, -12, 12, DEFAULT_VOICE_SETTINGS.pitchSemitones)
  const legacyFormantShift = mode === 'anime' ? Math.min(6, Math.max(0, pitchSemitones) * 0.55) : DEFAULT_VOICE_SETTINGS.formantShiftSemitones

  return {
    mode,
    mix: boundedNumber(parsed.mix, 0, 100, DEFAULT_VOICE_SETTINGS.mix),
    robotFrequencyHz: boundedNumber(parsed.robotFrequencyHz, 20, 140, DEFAULT_VOICE_SETTINGS.robotFrequencyHz),
    robotDrive: boundedNumber(parsed.robotDrive, 0, 100, DEFAULT_VOICE_SETTINGS.robotDrive),
    radioToneHz: boundedNumber(parsed.radioToneHz, 1_200, 9_000, DEFAULT_VOICE_SETTINGS.radioToneHz),
    pitchSemitones,
    formantShiftSemitones: boundedNumber(parsed.formantShiftSemitones, -6, 6, legacyFormantShift),
    toneHz: boundedNumber(parsed.toneHz, 1_600, 9_000, DEFAULT_VOICE_SETTINGS.toneHz),
    echoDelayMs: boundedNumber(parsed.echoDelayMs, 80, 650, DEFAULT_VOICE_SETTINGS.echoDelayMs),
    echoFeedback: boundedNumber(parsed.echoFeedback, 0, 72, DEFAULT_VOICE_SETTINGS.echoFeedback),
    cryingIntensity: boundedNumber(parsed.cryingIntensity, 0, 100, DEFAULT_VOICE_SETTINGS.cryingIntensity),
    roomSize: boundedNumber(parsed.roomSize, 0, 100, DEFAULT_VOICE_SETTINGS.roomSize),
    sceneLevel: boundedNumber(parsed.sceneLevel, 0, 100, DEFAULT_VOICE_SETTINGS.sceneLevel),
  }
}
