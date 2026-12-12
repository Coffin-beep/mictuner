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

test('trench battle schedules reshuffle five varied explosions every 40-second loop', async () => {
  const { createTrenchEventSchedule, TRENCH_SCENE_DURATION_SECONDS } = await sceneAudio
  const events = createTrenchEventSchedule(seededRandom(887))
  const repeated = createTrenchEventSchedule(seededRandom(887))
  const explosions = events.filter((event) => event.kind === 'explosion')

  assert.deepEqual(events, repeated)
  assert.equal(TRENCH_SCENE_DURATION_SECONDS, 40)
  assert.equal(events.length, 10)
  assert.equal(explosions.length, 5)
  assert.deepEqual(events.map((event) => event.startSeconds), [...events.map((event) => event.startSeconds)].sort((a, b) => a - b))
  assert.ok(events[0].startSeconds < 3)
  assert.ok(events.at(-1).startSeconds < TRENCH_SCENE_DURATION_SECONDS - 3.5)
  assert.deepEqual([...new Set(explosions.map((event) => event.variant))].sort(), [0, 1, 2, 3])
  assert.ok(events.every((event) => event.pan >= -0.78 && event.pan <= 0.78))
  assert.ok(events.every((event) => event.gain >= 0.82 && event.gain <= 1.14))
  assert.ok(events.every((event) => event.playbackRate >= 0.91 && event.playbackRate <= 1.09))
  assert.notDeepEqual(events, createTrenchEventSchedule(seededRandom(889)))
})

test('shell whistle samples are a bounded, deterministic falling tone', async () => {
  const { createShellWhistleSamples } = await sceneAudio
  const whistle = createShellWhistleSamples(8_000, seededRandom(541))
  const repeated = createShellWhistleSamples(8_000, seededRandom(541))
  const different = createShellWhistleSamples(8_000, seededRandom(542))
  const peak = peakOf(whistle.samples)

  assert.equal(whistle.durationSeconds, 1.05)
  assert.equal(whistle.samples.length, 8_400)
  assert.deepEqual(whistle.samples, repeated.samples)
  assert.notDeepEqual(whistle.samples, different.samples)
  assert.equal(whistle.samples[0], 0)
  assert.ok(Math.abs(whistle.samples.at(-1)) < 0.001)
  assert.ok(peak > 0.04 && peak < 0.25)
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
