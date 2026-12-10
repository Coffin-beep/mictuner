const assert = require('node:assert/strict')
const { test } = require('node:test')

const sceneAudio = import('../src/audio/scene-audio.mjs')

function seededRandom(seed = 1) {
  let state = seed >>> 0
  return () => {
    state = (1664525 * state + 1013904223) >>> 0
    return state / 0x1_0000_0000
  }
}

function peakOf(samples) {
  let peak = 0
  for (let index = 0; index < samples.length; index += 1) peak = Math.max(peak, Math.abs(samples[index] ?? 0))
  return peak
}

test('tank ambience is a bounded stereo engine loop', async () => {
  const { createSceneSamples } = await sceneAudio
  const samples = createSceneSamples(8_000, 'tank', seededRandom(10))

  assert.equal(samples.durationSeconds, 8)
  assert.equal(samples.left.length, 64_000)
  assert.equal(samples.right.length, 64_000)
  assert.ok(peakOf(samples.left) > 0.06)
  assert.ok(peakOf(samples.left) < 0.3)
  assert.notDeepEqual(samples.left, samples.right)
})

test('trench ambience contains distant stereo bursts without clipping', async () => {
  const { createSceneSamples } = await sceneAudio
  const samples = createSceneSamples(8_000, 'trench', seededRandom(20))

  assert.equal(samples.durationSeconds, 12)
  assert.equal(samples.left.length, 96_000)
  assert.equal(samples.right.length, 96_000)
  assert.ok(peakOf(samples.left) > 0.25)
  assert.ok(peakOf(samples.right) > 0.25)
  assert.ok(peakOf(samples.left) <= 0.85)
  assert.ok(peakOf(samples.right) <= 0.85)
  assert.notDeepEqual(samples.left, samples.right)
})

test('scene ambience rejects invalid sample rates and scene names', async () => {
  const { createSceneSamples } = await sceneAudio

  assert.throws(() => createSceneSamples(4_000, 'tank'), RangeError)
  assert.throws(() => createSceneSamples(48_000, 'battle'), TypeError)
})
