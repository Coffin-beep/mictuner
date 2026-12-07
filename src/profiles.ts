import type { ProcessingSettings } from './audio/types'
import { DEFAULT_SETTINGS } from './audio/types'

export interface Profile {
  id: string
  name: string
  description: string
  settings: ProcessingSettings
  custom?: boolean
}

export const BUILT_IN_PROFILES: Profile[] = [
  {
    id: 'voice-clean',
    name: 'Чистый голос',
    description: 'Естественная речь с мягкой коррекцией',
    settings: { ...DEFAULT_SETTINGS },
  },
  {
    id: 'stream',
    name: 'Стрим',
    description: 'Плотный голос и уверенный уровень',
    settings: {
      ...DEFAULT_SETTINGS,
      gainDb: 4,
      gateThresholdDb: -41,
      lowCutHz: 100,
      compressorThresholdDb: -23,
      compressorRatio: 3,
      eqLow: -2,
      eqBody: -1,
      eqPresence: 3,
      eqAir: 1,
    },
  },
  {
    id: 'quiet-room',
    name: 'Тихая комната',
    description: 'Бережная настройка для близкой записи',
    settings: {
      ...DEFAULT_SETTINGS,
      gainDb: 8,
      gateThresholdDb: -51,
      lowCutHz: 70,
      compressorThresholdDb: -22,
      compressorRatio: 2,
      eqLow: 0,
      eqBody: 1,
      eqPresence: 1,
      eqAir: 0,
    },
  },
  {
    id: 'unprocessed',
    name: 'Без обработки',
    description: 'Чистый вход без эффектов',
    settings: {
      ...DEFAULT_SETTINGS,
      gainDb: 0,
      gateEnabled: false,
      lowCutEnabled: false,
      compressorEnabled: false,
      eqEnabled: false,
    },
  },
]

export const readSavedProfiles = (): Profile[] => {
  try {
    const value = localStorage.getItem('mictuner.profiles')
    if (!value) return []
    const parsed = JSON.parse(value) as Profile[]
    return Array.isArray(parsed)
      ? parsed
        .filter((profile) => profile && profile.id && profile.name && profile.settings)
        .map((profile) => ({ ...profile, settings: { ...DEFAULT_SETTINGS, ...profile.settings } }))
      : []
  } catch {
    return []
  }
}
