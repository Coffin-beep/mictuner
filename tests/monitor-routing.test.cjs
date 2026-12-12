const assert = require('node:assert/strict')
const { test } = require('node:test')
const {
  getMonitoringGains,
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

test('headphone volume only changes the monitor path when outputs are separate', () => {
  const gains = getMonitoringGains(true, true, 40)
  assert.equal(gains.outputRouteGain, 0.55)
  assert.ok(Math.abs(gains.monitorGain - 0.22) < 1e-12)
})

test('headphone volume controls the shared route without duplicating it', () => {
  const gains = getMonitoringGains(true, false, 40)
  assert.ok(Math.abs(gains.outputRouteGain - 0.22) < 1e-12)
  assert.equal(gains.monitorGain, 0)
})

test('monitor volume is clamped and disabled outputs stay silent', () => {
  assert.equal(normalizeMonitorVolume(-20), 0)
  assert.equal(normalizeMonitorVolume(150), 100)
  assert.equal(normalizeMonitorVolume(Number.NaN), 100)
  assert.deepEqual(getMonitoringGains(false, true, 50), {
    outputRouteGain: 0,
    monitorGain: 0,
  })
})
