const assert = require('node:assert/strict')
const { test } = require('node:test')
const { cycleVoiceEffectMode, getMiniMeterPercent } = require('../src/mini-mode.mjs')

const modes = ['natural', 'robot', 'radio']

test('mini effect switching cycles forward and backward across the available modes', () => {
  assert.equal(cycleVoiceEffectMode('natural', 1, modes), 'robot')
  assert.equal(cycleVoiceEffectMode('radio', 1, modes), 'natural')
  assert.equal(cycleVoiceEffectMode('natural', -1, modes), 'radio')
  assert.equal(cycleVoiceEffectMode('robot', -1, modes), 'natural')
})

test('mini meter maps the microphone peak to a bounded percentage', () => {
  assert.equal(getMiniMeterPercent(Number.NEGATIVE_INFINITY), 0)
  assert.equal(getMiniMeterPercent(-90), 0)
  assert.equal(getMiniMeterPercent(-60), 0)
  assert.equal(getMiniMeterPercent(-30), 50)
  assert.equal(getMiniMeterPercent(0), 100)
  assert.equal(getMiniMeterPercent(12), 100)
})
