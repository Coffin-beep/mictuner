const clampSample = (value) => Math.max(-0.85, Math.min(0.85, value))

export function createSceneSamples(sampleRate, scene, random = Math.random) {
  if (!Number.isFinite(sampleRate) || sampleRate < 8_000 || sampleRate > 192_000) {
    throw new RangeError('Sample rate must be between 8 kHz and 192 kHz.')
  }
  if (scene !== 'tank' && scene !== 'trench') {
    throw new TypeError('Unknown MicTune ambience scene.')
  }

  const durationSeconds = scene === 'tank' ? 8 : 12
  const frameCount = Math.round(sampleRate * durationSeconds)
  const left = new Float32Array(frameCount)
  const right = new Float32Array(frameCount)

  if (scene === 'tank') {
    const clanks = [1.35, 4.2, 6.65]
    for (let frame = 0; frame < frameCount; frame += 1) {
      const time = frame / sampleRate
      const idle = 1 + 0.12 * Math.sin(2 * Math.PI * 0.22 * time)
      const engineLeft = idle * (
        0.075 * Math.sin(2 * Math.PI * 47 * time)
        + 0.032 * Math.sin(2 * Math.PI * 71 * time + 0.4)
        + 0.018 * Math.sin(2 * Math.PI * 119 * time)
      )
      const engineRight = idle * (
        0.072 * Math.sin(2 * Math.PI * 48.5 * time + 0.08)
        + 0.03 * Math.sin(2 * Math.PI * 73 * time + 0.55)
        + 0.016 * Math.sin(2 * Math.PI * 117 * time + 0.2)
      )
      const rattleLeft = (random() * 2 - 1) * 0.006
      const rattleRight = (random() * 2 - 1) * 0.006
      let clankLeft = 0
      let clankRight = 0
      for (const start of clanks) {
        const elapsed = time - start
        if (elapsed < 0 || elapsed > 0.24) continue
        const decay = Math.exp(-elapsed * 18)
        clankLeft += decay * (0.045 * Math.sin(2 * Math.PI * 310 * elapsed) + 0.018 * Math.sin(2 * Math.PI * 540 * elapsed))
        clankRight += decay * (0.04 * Math.sin(2 * Math.PI * 295 * elapsed) + 0.02 * Math.sin(2 * Math.PI * 505 * elapsed))
      }
      left[frame] = clampSample(engineLeft + rattleLeft + clankLeft)
      right[frame] = clampSample(engineRight + rattleRight + clankRight)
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

    const addDistantShot = (startSeconds, pan, strength) => {
      const startFrame = Math.round(startSeconds * sampleRate)
      const shotFrames = Math.min(Math.round(sampleRate * 0.82), frameCount - startFrame)
      const leftPan = Math.sqrt((1 - pan) / 2)
      const rightPan = Math.sqrt((1 + pan) / 2)
      for (let offset = 0; offset < shotFrames; offset += 1) {
        const time = offset / sampleRate
        const crack = (random() * 2 - 1) * 0.3 * Math.exp(-time * 48)
        const boom = Math.sin(2 * Math.PI * (92 - 34 * time) * time) * 0.22 * Math.exp(-time * 5.3)
        const echoTime = Math.max(0, time - 0.16)
        const echo = time > 0.16
          ? Math.sin(2 * Math.PI * (138 - 22 * echoTime) * echoTime) * 0.055 * Math.exp(-echoTime * 8)
          : 0
        const sample = (crack + boom + echo) * strength
        left[startFrame + offset] = clampSample((left[startFrame + offset] ?? 0) + sample * leftPan)
        right[startFrame + offset] = clampSample((right[startFrame + offset] ?? 0) + sample * rightPan)
      }
    }

    addDistantShot(0.9, -0.55, 0.78)
    addDistantShot(3.55, 0.35, 0.72)
    addDistantShot(6.65, 0.76, 0.82)
    addDistantShot(10.05, -0.15, 0.75)
  }

  return { left, right, durationSeconds }
}
