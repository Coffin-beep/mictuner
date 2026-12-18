const assert = require('node:assert/strict')
const { test } = require('node:test')
const { getRoomReverbParameters } = require('../src/audio/room-reverb.mjs')

test('larger rooms produce longer delay, decay, and darker reflections', () => {
  const small = getRoomReverbParameters(0)
  const large = getRoomReverbParameters(100)

  assert.equal(small.roomSize, 0)
  assert.equal(large.roomSize, 100)
  assert.ok(large.delayScale > small.delayScale)
  assert.ok(large.feedbackGain > small.feedbackGain)
  assert.ok(large.feedbackGain < 1)
  assert.ok(large.dampingHz < small.dampingHz)
})

test('room size and fallback values stay within supported limits', () => {
  assert.equal(getRoomReverbParameters(-10).roomSize, 0)
  assert.equal(getRoomReverbParameters(120).roomSize, 100)
  assert.equal(getRoomReverbParameters(Number.NaN).roomSize, 56)
  assert.equal(getRoomReverbParameters(Number.NaN, 72).roomSize, 72)
  assert.equal(getRoomReverbParameters(Number.NaN, Number.POSITIVE_INFINITY).roomSize, 56)
})
