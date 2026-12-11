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

test('tank ambience is deterministic for a seeded noise source', async () => {
  const { createSceneSamples } = await sceneAudio
  const first = createSceneSamples(8_000, 'tank', seededRandom(314))
  const second = createSceneSamples(8_000, 'tank', seededRandom(314))

  assert.deepEqual(first.left, second.left)
  assert.deepEqual(first.right, second.right)
})

test('trench ambience provides a bounded stereo wind bed for bundled events', async () => {
  const { createSceneSamples } = await sceneAudio
  const samples = createSceneSamples(8_000, 'trench', seededRandom(20))

  assert.equal(samples.durationSeconds, 12)
  assert.equal(samples.left.length, 96_000)
  assert.equal(samples.right.length, 96_000)
  assert.ok(peakOf(samples.left) > 0.02)
  assert.ok(peakOf(samples.left) < 0.1)
  assert.ok(peakOf(samples.right) < 0.1)
  assert.notDeepEqual(samples.left, samples.right)
})

test('mixes decoded audio clips at the requested offset with stereo panning', async () => {
  const { mixSceneClip } = await sceneAudio
  const destination = { left: new Float32Array(32), right: new Float32Array(32) }

  mixSceneClip(destination, {
    left: new Float32Array([1, 0.5, 0]),
    right: new Float32Array([1, 0.5, 0]),
    sampleRate: 8_000,
  }, {
    targetSampleRate: 8_000,
    startSeconds: 0.001,
    gain: 0.5,
    pan: 1,
  })

  assert.equal(destination.left[8], 0)
  assert.equal(destination.right[8], 0.5)
  assert.equal(destination.right[9], 0.25)
})

test('scene ambience rejects invalid sample rates and scene names', async () => {
  const { createSceneSamples } = await sceneAudio

  assert.throws(() => createSceneSamples(4_000, 'tank'), RangeError)
  assert.throws(() => createSceneSamples(48_000, 'battle'), TypeError)
})
