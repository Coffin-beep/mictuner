const assert = require('node:assert/strict')
const { test } = require('node:test')
const { hasSeparateMonitorOutput } = require('../src/audio/monitor-routing.mjs')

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
