const assert = require('node:assert/strict')
const { test } = require('node:test')
const {
  findWindowsMicTuneEndpoints,
  getWindowsMicTuneRouteState,
  isMicTuneVirtualInputDevice,
  isMicTuneVirtualOutputDevice,
} = require('../src/audio/device-routing.mjs')

const inputs = [
  { deviceId: 'mic-1', label: 'USB Microphone' },
  { deviceId: 'mictune-input', label: 'Microphone (MicTune Virtual Microphone)' },
]
const outputs = [
  { deviceId: 'speaker-1', label: 'Headphones' },
  { deviceId: 'mictune-output', label: 'Speakers (MicTune Virtual Output)' },
]

test('recognizes only MicTune virtual endpoints in their respective directions', () => {
  assert.equal(isMicTuneVirtualInputDevice('Microphone (MicTune Virtual Microphone)'), true)
  assert.equal(isMicTuneVirtualOutputDevice('Speakers (MicTune Virtual Output)'), true)
  assert.equal(isMicTuneVirtualOutputDevice('MicTune-Discord'), true)
  assert.equal(isMicTuneVirtualOutputDevice('Headphones (MicTune USB Audio)'), false)
  assert.equal(isMicTuneVirtualInputDevice('USB Microphone'), false)
  assert.equal(isMicTuneVirtualOutputDevice('Speakers'), false)
  assert.equal(isMicTuneVirtualOutputDevice('VB-Audio Cable Input'), false)
  assert.equal(isMicTuneVirtualInputDevice('Stereo Mix'), false)
})

test('matches MicTune output to the capture endpoint target apps should select', () => {
  assert.deepEqual(findWindowsMicTuneEndpoints(inputs, outputs), {
    targetAppInput: inputs[1],
    micTuneOutput: outputs[1],
  })
})

test('reports the Windows virtual route as missing until both endpoints exist', () => {
  assert.equal(getWindowsMicTuneRouteState(inputs, outputs.slice(0, 1), 'mictune-output'), 'driver-missing')
  assert.equal(getWindowsMicTuneRouteState(inputs.slice(0, 1), outputs, 'mictune-output'), 'driver-missing')
})

test('reports when the driver is present but MicTune is not routed through it', () => {
  assert.equal(getWindowsMicTuneRouteState(inputs, outputs, ''), 'select-output')
  assert.equal(getWindowsMicTuneRouteState(inputs, outputs, 'speaker-1'), 'select-output')
  assert.equal(getWindowsMicTuneRouteState(inputs, outputs, 'mictune-output'), 'ready')
})
