const assert = require('node:assert/strict')
const { test } = require('node:test')
const {
  getAudioRoutingGains,
  hasSeparateMonitorOutput,
  normalizeMonitorVolume,
} = require('../src/audio/monitor-routing.mjs')

test('does not create a duplicate monitor path when both outputs use the system default', () => {
  assert.equal(hasSeparateMonitorOutput('', ''), false)
  assert.equal(hasSeparateMonitorOutput('default', ''), false)
  assert.equal(hasSeparateMonitorOutput('', 'default'), false)
})

test('treats the same explicitly selected device as one output', () => {
  assert.equal(hasSeparateMonitorOutput('headphones-1', 'headphones-1'), false)
})

test('keeps a separate monitor path when the app route and headphones differ', () => {
  assert.equal(hasSeparateMonitorOutput('virtual-app-route', 'headphones-1'), true)
  assert.equal(hasSeparateMonitorOutput('headphones-1', ''), true)
})

test('the output toggle controls only the selected app route when devices are separate', () => {
  assert.deepEqual(getAudioRoutingGains(true, false, true), {
    outputRouteGain: 0.55,
    monitorGain: 0,
  })
  assert.deepEqual(getAudioRoutingGains(false, false, true), {
    outputRouteGain: 0,
    monitorGain: 0,
  })
})

test('the monitoring toggle controls only the headphone path when devices are separate', () => {
  const gains = getAudioRoutingGains(false, true, true, 40)
  assert.equal(gains.outputRouteGain, 0)
  assert.ok(Math.abs(gains.monitorGain - 0.22) < 1e-12)
})

test('both separate output paths can be enabled independently at the same time', () => {
  const gains = getAudioRoutingGains(true, true, true, 40)
  assert.equal(gains.outputRouteGain, 0.55)
  assert.ok(Math.abs(gains.monitorGain - 0.22) < 1e-12)
})

test('a shared device uses one output path and keeps output available while either toggle is on', () => {
  assert.deepEqual(getAudioRoutingGains(true, false, false, 40), {
    outputRouteGain: 0.55,
    monitorGain: 0,
  })
  const monitorOnly = getAudioRoutingGains(false, true, false, 40)
  assert.ok(Math.abs(monitorOnly.outputRouteGain - 0.22) < 1e-12)
  assert.equal(monitorOnly.monitorGain, 0)
  const bothEnabled = getAudioRoutingGains(true, true, false, 40)
  assert.ok(Math.abs(bothEnabled.outputRouteGain - 0.22) < 1e-12)
  assert.equal(bothEnabled.monitorGain, 0)
  assert.deepEqual(getAudioRoutingGains(false, false, false, 40), {
    outputRouteGain: 0,
    monitorGain: 0,
  })
})

test('monitor volume is clamped and disabled output paths stay silent', () => {
  assert.equal(normalizeMonitorVolume(-20), 0)
  assert.equal(normalizeMonitorVolume(150), 100)
  assert.equal(normalizeMonitorVolume(Number.NaN), 100)
  assert.deepEqual(getAudioRoutingGains(false, false, true, 50), {
    outputRouteGain: 0,
    monitorGain: 0,
  })
})
