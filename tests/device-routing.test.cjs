const assert = require('node:assert/strict')
const { test } = require('node:test')
const {
  findWindowsVbCableEndpoints,
  getWindowsVbCableRouteState,
  isApplicationRouteOutputDevice,
  isVbCableCaptureEndpoint,
  isVbCablePlaybackEndpoint,
} = require('../src/audio/device-routing.mjs')

const inputs = [
  { deviceId: 'mic-1', label: 'USB Microphone' },
  { deviceId: 'vb-cable-capture', label: 'CABLE Output (VB-Audio Virtual Cable)' },
]
const outputs = [
  { deviceId: 'speaker-1', label: 'Headphones' },
  { deviceId: 'vb-cable-playback', label: 'CABLE Input (VB-Audio Virtual Cable)' },
]

test('recognizes the VB-CABLE playback and capture endpoints by direction', () => {
  assert.equal(isVbCablePlaybackEndpoint('CABLE Input (VB-Audio Virtual Cable)'), true)
  assert.equal(isVbCableCaptureEndpoint('CABLE Output (VB-Audio Virtual Cable)'), true)
  assert.equal(isVbCablePlaybackEndpoint('Headphones'), false)
  assert.equal(isVbCableCaptureEndpoint('Stereo Mix'), false)
  assert.equal(isVbCablePlaybackEndpoint('MicTune-Discord'), false)
  assert.equal(isVbCableCaptureEndpoint('Microphone (MicTune Virtual Microphone)'), false)
})

test('matches CABLE Input for MicTune output to CABLE Output for the target app', () => {
  assert.deepEqual(findWindowsVbCableEndpoints(inputs, outputs), {
    inputForTargetApp: inputs[1],
    outputForMicTune: outputs[1],
  })
})

test('reports a missing route until both VB-CABLE endpoints are present', () => {
  assert.equal(getWindowsVbCableRouteState(inputs, outputs.slice(0, 1), 'vb-cable-playback'), 'cable-missing')
  assert.equal(getWindowsVbCableRouteState(inputs.slice(0, 1), outputs, 'vb-cable-playback'), 'cable-missing')
})

test('reports when VB-CABLE is available but MicTune has not selected CABLE Input', () => {
  assert.equal(getWindowsVbCableRouteState(inputs, outputs, ''), 'select-output')
  assert.equal(getWindowsVbCableRouteState(inputs, outputs, 'speaker-1'), 'select-output')
  assert.equal(getWindowsVbCableRouteState(inputs, outputs, 'vb-cable-playback'), 'ready')
})

test('excludes VB-CABLE and MicTune virtual app routes from headphone choices', () => {
  assert.equal(isApplicationRouteOutputDevice('CABLE Input (VB-Audio Virtual Cable)'), true)
  assert.equal(isApplicationRouteOutputDevice('MicTune-Discord'), true)
  assert.equal(isApplicationRouteOutputDevice('Headphones'), false)
})
