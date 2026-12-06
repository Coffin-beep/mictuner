export interface ProcessingSettings {
  gainDb: number
  gateEnabled: boolean
  gateThresholdDb: number
  lowCutEnabled: boolean
  lowCutHz: number
  compressorEnabled: boolean
  compressorThresholdDb: number
  compressorRatio: number
  eqEnabled: boolean
  eqLow: number
  eqBody: number
  eqPresence: number
  eqAir: number
}

export interface AudioInputDevice {
  deviceId: string
  label: string
}

export interface AudioOutputDevice {
  deviceId: string
  label: string
}

export interface AudioMeterSnapshot {
  waveform: number[]
  inputDb: number
  peakDb: number
  outputDb: number
}

export const DEFAULT_SETTINGS: ProcessingSettings = {
  gainDb: 6,
  gateEnabled: true,
  gateThresholdDb: -44,
  lowCutEnabled: true,
  lowCutHz: 80,
  compressorEnabled: true,
  compressorThresholdDb: -20,
  compressorRatio: 2.5,
  eqEnabled: true,
  eqLow: -1,
  eqBody: -1,
  eqPresence: 2,
  eqAir: 1,
}

export const EMPTY_METER: AudioMeterSnapshot = {
  waveform: Array.from({ length: 128 }, () => 0),
  inputDb: Number.NEGATIVE_INFINITY,
  peakDb: Number.NEGATIVE_INFINITY,
  outputDb: Number.NEGATIVE_INFINITY,
}
