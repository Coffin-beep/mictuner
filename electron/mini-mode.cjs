const VOICE_EFFECT_MODES = new Set([
  'natural',
  'robot',
  'radio',
  'deep',
  'chipmunk',
  'cartoon',
  'duck',
  'goblin',
  'anime',
  'crying',
  'alien',
  'telephone',
  'megaphone',
  'echo',
  'barrel',
  'tank',
  'trench',
])

const emptyLevel = Number.NEGATIVE_INFINITY

const EMPTY_MINI_OVERLAY_STATE = Object.freeze({
  connected: false,
  muted: false,
  mode: 'natural',
  inputDb: emptyLevel,
  peakDb: emptyLevel,
  outputDb: emptyLevel,
  activeDeviceName: '',
})

function finiteLevel(value) {
  return Number.isFinite(value) ? value : emptyLevel
}

function normalizeMiniOverlayState(value) {
  const state = value && typeof value === 'object' ? value : {}
  return {
    connected: Boolean(state.connected),
    muted: Boolean(state.muted),
    mode: VOICE_EFFECT_MODES.has(state.mode) ? state.mode : 'natural',
    inputDb: finiteLevel(state.inputDb),
    peakDb: finiteLevel(state.peakDb),
    outputDb: finiteLevel(state.outputDb),
    activeDeviceName: typeof state.activeDeviceName === 'string' ? state.activeDeviceName.slice(0, 96) : '',
  }
}

function isMiniOverlayCommand(value) {
  if (!value || typeof value !== 'object') return false
  if (value.type === 'toggle-mute') return true
  return value.type === 'cycle-effect' && (value.direction === -1 || value.direction === 1)
}

module.exports = {
  EMPTY_MINI_OVERLAY_STATE,
  isMiniOverlayCommand,
  normalizeMiniOverlayState,
}
