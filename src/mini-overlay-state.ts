import type { VoiceEffectMode } from './audio/types'

export interface MiniOverlayState {
  connected: boolean
  muted: boolean
  mode: VoiceEffectMode
  inputDb: number
  peakDb: number
  outputDb: number
  activeDeviceName: string
}

export type MiniOverlayCommand =
  | { type: 'toggle-mute' }
  | { type: 'cycle-effect'; direction: -1 | 1 }

export const MINI_EFFECT_LABELS: Readonly<Record<VoiceEffectMode, string>> = {
  natural: 'Чистый',
  robot: 'Робот',
  radio: 'Рация',
  deep: 'Ниже',
  chipmunk: 'Выше',
  cartoon: 'Мультяшка',
  duck: 'Утка',
  goblin: 'Гоблин',
  anime: 'Аниме-гёрл',
  crying: 'Заплаканный голос',
  alien: 'Инопланетянин',
  telephone: 'Телефон',
  megaphone: 'Мегафон',
  echo: 'Эхо',
  room: 'Комната',
  barrel: 'Бочка',
  tank: 'Танк',
  trench: 'Окоп',
}

export const EMPTY_MINI_OVERLAY_STATE: MiniOverlayState = {
  connected: false,
  muted: false,
  mode: 'natural',
  inputDb: Number.NEGATIVE_INFINITY,
  peakDb: Number.NEGATIVE_INFINITY,
  outputDb: Number.NEGATIVE_INFINITY,
  activeDeviceName: '',
}
