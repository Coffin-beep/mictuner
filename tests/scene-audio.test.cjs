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

  assert.equal(samples.durationSeconds, 40)
  assert.equal(samples.left.length, 320_000)
  assert.equal(samples.right.length, 320_000)
  assert.ok(peakOf(samples.left) > 0.02)
  assert.ok(peakOf(samples.left) < 0.1)
  assert.ok(peakOf(samples.right) < 0.1)
  assert.notDeepEqual(samples.left, samples.right)
})

test('trench battle events use a jittered, deterministic schedule across the long ambience loop', async () => {
  const { createTrenchEventSchedule, TRENCH_SCENE_DURATION_SECONDS } = await sceneAudio
  const events = createTrenchEventSchedule(seededRandom(887))
  const repeated = createTrenchEventSchedule(seededRandom(887))
  const explosions = events.filter((event) => event.kind === 'explosion')

  assert.deepEqual(events, repeated)
  assert.equal(TRENCH_SCENE_DURATION_SECONDS, 40)
  assert.equal(events.length, 8)
  assert.equal(explosions.length, 4)
  assert.deepEqual(events.map((event) => event.startSeconds), [...events.map((event) => event.startSeconds)].sort((a, b) => a - b))
  assert.ok(events[0].startSeconds < 3)
  assert.ok(events.at(-1).startSeconds < TRENCH_SCENE_DURATION_SECONDS - 7)
  assert.ok(explosions.every((event) => event.variant >= 0 && event.variant <= 2))
  assert.ok(events.every((event) => event.pan >= -0.72 && event.pan <= 0.72))
  assert.ok(events.every((event) => event.gain >= 0.82 && event.gain <= 1.14))
  assert.notDeepEqual(events, createTrenchEventSchedule(seededRandom(889)))
})

test('trench event schedule rejects invalid random sources', async () => {
  const { createTrenchEventSchedule } = await sceneAudio

  assert.throws(() => createTrenchEventSchedule(null), TypeError)
  assert.throws(() => createTrenchEventSchedule(() => 1), RangeError)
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
