const assert = require('node:assert/strict')
const { test } = require('node:test')
const {
  EMPTY_MINI_OVERLAY_STATE,
  isMiniOverlayCommand,
  normalizeMiniOverlayState,
} = require('../electron/mini-mode.cjs')

test('normalizes mini overlay state to the supported effect and meter values', () => {
  assert.deepEqual(normalizeMiniOverlayState({
    connected: 1,
    muted: true,
    mode: 'robot',
    inputDb: -24.4,
    peakDb: -7,
    outputDb: Number.NaN,
    activeDeviceName: 'USB Mic',
  }), {
    connected: true,
    muted: true,
    mode: 'robot',
    inputDb: -24.4,
    peakDb: -7,
    outputDb: Number.NEGATIVE_INFINITY,
    activeDeviceName: 'USB Mic',
  })
  assert.equal(normalizeMiniOverlayState({ mode: 'duck' }).mode, 'duck')
  assert.deepEqual(normalizeMiniOverlayState({ mode: 'invalid', activeDeviceName: 5 }), EMPTY_MINI_OVERLAY_STATE)
})

test('accepts only mute and directional effect-cycle commands', () => {
  assert.equal(isMiniOverlayCommand({ type: 'toggle-mute' }), true)
  assert.equal(isMiniOverlayCommand({ type: 'cycle-effect', direction: -1 }), true)
  assert.equal(isMiniOverlayCommand({ type: 'cycle-effect', direction: 1 }), true)
  assert.equal(isMiniOverlayCommand({ type: 'cycle-effect', direction: 0 }), false)
  assert.equal(isMiniOverlayCommand({ type: 'execute', command: 'anything' }), false)
  assert.equal(isMiniOverlayCommand(null), false)
})
