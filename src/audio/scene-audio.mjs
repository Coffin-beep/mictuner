const clampSample = (value) => Math.max(-0.85, Math.min(0.85, value))

export const TRENCH_SCENE_DURATION_SECONDS = 40

const trenchEventSlots = [
  { kind: 'gunfire', startSeconds: 1.6, jitterSeconds: 1.2 },
  { kind: 'explosion', startSeconds: 5.5, jitterSeconds: 1.4 },
  { kind: 'volley', startSeconds: 9.5, jitterSeconds: 1.2 },
  { kind: 'explosion', startSeconds: 13.2, jitterSeconds: 1.4 },
  { kind: 'gunfire', startSeconds: 17.1, jitterSeconds: 1.3 },
  { kind: 'explosion', startSeconds: 21.0, jitterSeconds: 1.3 },
  { kind: 'volley', startSeconds: 25.0, jitterSeconds: 1.2 },
  { kind: 'explosion', startSeconds: 29.0, jitterSeconds: 1.2 },
  { kind: 'gunfire', startSeconds: 32.4, jitterSeconds: 1.2 },
  { kind: 'explosion', startSeconds: 35.4, jitterSeconds: 1.1 },
]

function randomValue(random, message = 'The random number generator must return a value in [0, 1).') {
  const value = random()
  if (!Number.isFinite(value) || value < 0 || value >= 1) {
    throw new RangeError(message)
  }
  return value
}

export function createTrenchEventSchedule(random = Math.random) {
  if (typeof random !== 'function') {
    throw new TypeError('A random number generator function is required.')
  }

  // Each cycle deliberately contains a nearby, distant, heavy, and whistling
  // explosion. Their order and the fifth blast change on every loop.
  const explosionVariants = [0, 1, 2, 3, Math.floor(randomValue(random) * 4)]
  for (let index = explosionVariants.length - 1; index > 0; index -= 1) {
    const swapIndex = Math.floor(randomValue(random) * (index + 1))
    ;[explosionVariants[index], explosionVariants[swapIndex]] = [explosionVariants[swapIndex], explosionVariants[index]]
  }

  let explosionIndex = 0
  return trenchEventSlots.map((slot) => {
    const event = {
      kind: slot.kind,
      startSeconds: slot.startSeconds + (randomValue(random) - 0.5) * slot.jitterSeconds,
      variant: slot.kind === 'explosion' ? explosionVariants[explosionIndex++] : 0,
      gain: (slot.kind === 'explosion' ? 0.9 : 0.82) + randomValue(random) * (slot.kind === 'explosion' ? 0.2 : 0.32),
      pan: (randomValue(random) * 2 - 1) * 0.78,
      playbackRate: 0.91 + randomValue(random) * 0.18,
    }
    if (slot.kind !== 'volley') return event

    return {
      ...event,
      shotCount: 4 + Math.floor(randomValue(random) * 3),
      cadenceSeconds: 0.17 + randomValue(random) * 0.12,
    }
  }).sort((left, right) => left.startSeconds - right.startSeconds)
}

export function createShellWhistleSamples(sampleRate, random = Math.random) {
  if (!Number.isFinite(sampleRate) || sampleRate < 8_000 || sampleRate > 192_000) {
    throw new RangeError('Sample rate must be between 8 kHz and 192 kHz.')
  }
  if (typeof random !== 'function') {
    throw new TypeError('A random number generator function is required.')
  }

  const durationSeconds = 2.15
  const frameCount = Math.round(sampleRate * durationSeconds)
  const samples = new Float32Array(frameCount)
  const startFrequency = 1_780 + randomValue(random) * 480
  const endFrequency = 300 + randomValue(random) * 190
  const frequencyRatio = endFrequency / startFrequency
  const passPosition = 0.53 + randomValue(random) * 0.1
  const flutterFrequency = 2.1 + randomValue(random) * 0.65
  const flutterDepth = 0.035 + randomValue(random) * 0.025
  const flutterPhase = randomValue(random) * Math.PI * 2
  const phaseStep = (2 * Math.PI) / sampleRate
  let phase = 0
  let overtonePhase = 0
  let lowNoise = 0
  let bodyNoise = 0

  for (let frame = 0; frame < frameCount; frame += 1) {
    const time = frame / sampleRate
    const progress = frame / Math.max(1, frameCount - 1)
    const baseFrequency = startFrequency * Math.exp(Math.log(frequencyRatio) * progress)
    const flutter = 1 + flutterDepth * Math.sin(2 * Math.PI * flutterFrequency * time + flutterPhase)
    const frequency = baseFrequency * flutter
    phase += phaseStep * frequency
    overtonePhase += phaseStep * frequency * (1.42 + 0.025 * Math.sin(2 * Math.PI * 0.7 * time))

    const whiteNoise = randomValue(random) * 2 - 1
    lowNoise += 0.018 * (whiteNoise - lowNoise)
    bodyNoise += 0.085 * (whiteNoise - bodyNoise)
    const rushingAir = whiteNoise - bodyNoise
    const turbulentBody = bodyNoise - lowNoise
    const distanceFromPass = (progress - passPosition) / 0.22
    const passEnvelope = Math.exp(-1.25 * distanceFromPass * distanceFromPass)
    const attackProgress = Math.min(1, progress / 0.09)
    const releaseProgress = Math.min(1, (1 - progress) / 0.14)
    const attack = attackProgress * attackProgress * (3 - 2 * attackProgress)
    const release = releaseProgress * releaseProgress * (3 - 2 * releaseProgress)
    const envelope = attack * release * (0.1 + passEnvelope * 0.9)
    const tone = (
      (0.11 + passEnvelope * 0.025) * Math.sin(phase)
      + 0.022 * Math.sin(phase * 2 + 0.37)
      + 0.016 * Math.sin(overtonePhase + 0.2)
    )
    const airRush = rushingAir * (0.018 + passEnvelope * 0.058)
    const lowRush = turbulentBody * (0.032 + passEnvelope * 0.074)

    samples[frame] = envelope * (tone + airRush + lowRush)
  }

  return { samples, durationSeconds }
}

export function createSceneSamples(sampleRate, scene, random = Math.random) {
  if (!Number.isFinite(sampleRate) || sampleRate < 8_000 || sampleRate > 192_000) {
    throw new RangeError('Sample rate must be between 8 kHz and 192 kHz.')
  }
  if (scene !== 'tank' && scene !== 'trench') {
    throw new TypeError('Unknown MicTune ambience scene.')
  }

  const durationSeconds = scene === 'tank' ? 8 : TRENCH_SCENE_DURATION_SECONDS
  const frameCount = Math.round(sampleRate * durationSeconds)
  const left = new Float32Array(frameCount)
  const right = new Float32Array(frameCount)

  if (scene === 'tank') {
    const clanks = [1.05, 2.85, 4.7, 6.55]
    const phaseStep = (2 * Math.PI) / sampleRate
    let enginePhase = 0
    let rattleLeft = 0
    let rattleRight = 0

    for (let frame = 0; frame < frameCount; frame += 1) {
      const time = frame / sampleRate
      // A diesel-like firing rhythm: the RPM breathes slowly but returns to the
      // same phase at the eight-second loop boundary.
      const rpmHz = 34 + 1.1 * Math.sin(2 * Math.PI * 0.25 * time) + 0.3 * Math.sin(2 * Math.PI * 0.5 * time + 0.35)
      const idle = 1 + 0.065 * Math.sin(2 * Math.PI * 0.25 * time) + 0.025 * Math.sin(2 * Math.PI * 0.5 * time + 0.5)
      const engineLeft = idle * (
        0.078 * Math.sin(enginePhase)
        + 0.038 * Math.sin(2 * enginePhase + 0.24)
        + 0.021 * Math.sin(3 * enginePhase + 0.55)
        + 0.011 * Math.sin(4 * enginePhase + 0.82)
      )
      const engineRight = idle * (
        0.074 * Math.sin(enginePhase + 0.045)
        + 0.035 * Math.sin(2 * enginePhase + 0.31)
        + 0.023 * Math.sin(3 * enginePhase + 0.66)
        + 0.01 * Math.sin(4 * enginePhase + 0.96)
      )

      const whiteLeft = random() * 2 - 1
      const whiteRight = random() * 2 - 1
      rattleLeft += 0.035 * (whiteLeft - rattleLeft)
      rattleRight += 0.035 * (whiteRight - rattleRight)
      const trackCycle = (time * 4) % 1
      const trackPulse = Math.exp(-trackCycle * 26) * Math.sin(2 * Math.PI * 68 * trackCycle) * 0.004

      let clankLeft = 0
      let clankRight = 0
      for (const start of clanks) {
        const elapsed = time - start
        if (elapsed < 0 || elapsed > 0.32) continue
        const attack = Math.min(1, elapsed * 110)
        const decay = attack * Math.exp(-elapsed * 13)
        clankLeft += decay * (
          0.035 * Math.sin(2 * Math.PI * 245 * elapsed)
          + 0.021 * Math.sin(2 * Math.PI * 418 * elapsed + 0.2)
          + 0.012 * Math.sin(2 * Math.PI * 735 * elapsed)
        )
        clankRight += decay * (
          0.032 * Math.sin(2 * Math.PI * 232 * elapsed + 0.12)
          + 0.022 * Math.sin(2 * Math.PI * 395 * elapsed + 0.3)
          + 0.011 * Math.sin(2 * Math.PI * 690 * elapsed + 0.1)
        )
      }

      left[frame] = clampSample(engineLeft + rattleLeft * 0.09 + trackPulse + clankLeft)
      right[frame] = clampSample(engineRight + rattleRight * 0.09 - trackPulse * 0.82 + clankRight)
    }
  } else {
    let windLeft = 0
    let windRight = 0
    for (let frame = 0; frame < frameCount; frame += 1) {
      const whiteLeft = random() * 2 - 1
      const whiteRight = random() * 2 - 1
      windLeft += 0.018 * (whiteLeft - windLeft)
      windRight += 0.018 * (whiteRight - windRight)
      left[frame] = clampSample(windLeft * 0.18 + whiteLeft * 0.007)
      right[frame] = clampSample(windRight * 0.18 + whiteRight * 0.007)
    }

    // Distant gunfire and explosions are mixed from the bundled CC0 recordings
    // by AudioEngine; this function intentionally creates only the wind bed.
  }

  return { left, right, durationSeconds }
}

export function mixSceneClip(destination, clip, {
  targetSampleRate,
  startSeconds = 0,
  gain = 1,
  pan = 0,
  lowpassHz = Number.POSITIVE_INFINITY,
} = {}) {
  if (!destination?.left || !destination?.right || !clip?.left) {
    throw new TypeError('Scene and clip audio must contain left-channel samples.')
  }
  if (!Number.isFinite(targetSampleRate) || targetSampleRate <= 0) {
    throw new RangeError('Target sample rate must be a positive finite number.')
  }
  const sourceSampleRate = clip.sampleRate ?? targetSampleRate
  if (!Number.isFinite(sourceSampleRate) || sourceSampleRate <= 0) {
    throw new RangeError('Clip sample rate must be a positive finite number.')
  }
  if (!Number.isFinite(startSeconds) || startSeconds < 0 || !Number.isFinite(gain) || gain < 0) {
    throw new RangeError('Clip start time and gain must be non-negative finite numbers.')
  }

  const frameCount = Math.min(destination.left.length, destination.right.length)
  const startFrame = Math.round(startSeconds * targetSampleRate)
  if (startFrame >= frameCount || !clip.left.length) return destination

  const sourceRight = clip.right ?? clip.left
  const sourceFrameCount = Math.min(clip.left.length, sourceRight.length)
  const sourceStep = sourceSampleRate / targetSampleRate
  const framesToMix = Math.min(
    frameCount - startFrame,
    Math.ceil(sourceFrameCount / sourceStep),
  )
  const panPosition = Math.max(-1, Math.min(1, pan))
  const leftPan = panPosition > 0 ? 1 - panPosition : 1
  const rightPan = panPosition < 0 ? 1 + panPosition : 1
  const cutoff = Number.isFinite(lowpassHz)
    ? Math.max(20, Math.min(targetSampleRate * 0.49, lowpassHz))
    : Number.POSITIVE_INFINITY
  const lowpassAlpha = Number.isFinite(cutoff)
    ? 1 - Math.exp((-2 * Math.PI * cutoff) / targetSampleRate)
    : 1
  let filteredLeft = 0
  let filteredRight = 0

  for (let offset = 0; offset < framesToMix; offset += 1) {
    const sourcePosition = offset * sourceStep
    const sourceIndex = Math.min(sourceFrameCount - 1, Math.floor(sourcePosition))
    const nextSourceIndex = Math.min(sourceFrameCount - 1, sourceIndex + 1)
    const fraction = sourcePosition - sourceIndex
    const inputLeft = (clip.left[sourceIndex] ?? 0)
      + ((clip.left[nextSourceIndex] ?? clip.left[sourceIndex] ?? 0) - (clip.left[sourceIndex] ?? 0)) * fraction
    const inputRight = (sourceRight[sourceIndex] ?? 0)
      + ((sourceRight[nextSourceIndex] ?? sourceRight[sourceIndex] ?? 0) - (sourceRight[sourceIndex] ?? 0)) * fraction
    filteredLeft += lowpassAlpha * (inputLeft - filteredLeft)
    filteredRight += lowpassAlpha * (inputRight - filteredRight)

    const destinationIndex = startFrame + offset
    destination.left[destinationIndex] = clampSample(
      destination.left[destinationIndex] + filteredLeft * gain * leftPan,
    )
    destination.right[destinationIndex] = clampSample(
      destination.right[destinationIndex] + filteredRight * gain * rightPan,
    )
  }

  return destination
}
