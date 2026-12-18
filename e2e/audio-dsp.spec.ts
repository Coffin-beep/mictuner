import { expect, test } from '@playwright/test'

const effectModes = [
  'robot',
  'radio',
  'deep',
  'chipmunk',
  'cartoon',
  'duck',
  'goblin',
  'anime',
  'crying',
  'alien',
  'telephone',
  'megaphone',
  'echo',
  'room',
  'barrel',
  'tank',
  'trench',
]

test('OfflineAudioContext snapshots stay finite and reflect every selected effect', async ({ page }) => {
  await page.goto('/')

  const snapshots = await page.evaluate(async (modes) => {
    const rackModuleUrl: string = '/src/audio/effects/voice-effect-rack.ts'
    const typesModuleUrl: string = '/src/audio/types.ts'
    const [{ VoiceEffectRack }, { DEFAULT_VOICE_SETTINGS }] = await Promise.all([
      import(rackModuleUrl),
      import(typesModuleUrl),
    ])
    const sampleRate = 48_000
    const frameCount = sampleRate
    const inputSamples = new Float32Array(frameCount)
    for (let index = 0; index < frameCount; index += 1) {
      const time = index / sampleRate
      inputSamples[index] = 0.14 * Math.sin(2 * Math.PI * 176 * time)
        + 0.07 * Math.sin(2 * Math.PI * 440 * time)
        + 0.035 * Math.sin(2 * Math.PI * 1_300 * time)
    }

    async function render(mode: string) {
      const context = new OfflineAudioContext(1, frameCount, sampleRate)
      const input = context.createGain()
      const output = context.createGain()
      output.connect(context.destination)
      const buffer = context.createBuffer(1, frameCount, sampleRate)
      buffer.copyToChannel(inputSamples, 0)
      const source = context.createBufferSource()
      source.buffer = buffer
      source.connect(input)
      source.start(0)

      const rack = new VoiceEffectRack(context, input, output, false)
      rack.update({
        ...DEFAULT_VOICE_SETTINGS,
        mode,
        mix: 100,
        sceneLevel: 0,
      })
      const rendered = await context.startRendering()
      const samples = rendered.getChannelData(0)
      let energy = 0
      let difference = 0
      let peak = 0
      let positiveCrossings = 0
      for (let index = 0; index < samples.length; index += 1) {
        const sample = samples[index] ?? 0
        const delta = sample - inputSamples[index]!
        energy += sample * sample
        difference += delta * delta
        peak = Math.max(peak, Math.abs(sample))
        if (index > 0 && (samples[index - 1] ?? 0) <= 0 && sample > 0) positiveCrossings += 1
      }
      rack.dispose()

      return {
        mode,
        rms: Math.sqrt(energy / samples.length),
        differenceRms: Math.sqrt(difference / samples.length),
        peak,
        positiveCrossings,
        fingerprint: Array.from({ length: 32 }, (_, point) => {
          const sample = samples[Math.floor((point + 0.5) * samples.length / 32)] ?? 0
          return Math.round(sample * 100_000)
        }),
        finite: samples.every(Number.isFinite),
      }
    }

    const clean = await render('natural')
    const effects = []
    const repeats = []
    for (const mode of modes) {
      const first = await render(mode)
      const second = await render(mode)
      effects.push(first)
      repeats.push({ mode, matches: first.fingerprint.every((sample, index) => sample === second.fingerprint[index]) })
    }
    return { clean, effects, repeats }
  }, effectModes)

  expect(snapshots.clean.finite).toBe(true)
  expect(snapshots.clean.differenceRms).toBeLessThan(0.00001)
  expect(snapshots.clean.rms).toBeGreaterThan(0.01)
  expect(snapshots.effects).toHaveLength(effectModes.length)
  expect(snapshots.repeats).toHaveLength(effectModes.length)
  expect(snapshots.repeats.every((entry) => entry.matches)).toBe(true)

  for (const snapshot of snapshots.effects) {
    expect(snapshot.finite, `${snapshot.mode} should not emit NaN or infinite samples`).toBe(true)
    expect(snapshot.rms, `${snapshot.mode} should keep a measurable voice signal`).toBeGreaterThan(0.005)
    expect(snapshot.differenceRms, `${snapshot.mode} should differ from the clean input`).toBeGreaterThan(0.003)
    expect(snapshot.peak, `${snapshot.mode} should stay finite and bounded`).toBeLessThan(2)
    expect(snapshot.positiveCrossings).toBeGreaterThan(0)
  }
})

test('the clean mode allocates no effect graph and switching modes replaces the active module', async ({ page }) => {
  await page.goto('/')

  const state = await page.evaluate(async () => {
    const rackModuleUrl: string = '/src/audio/effects/voice-effect-rack.ts'
    const typesModuleUrl: string = '/src/audio/types.ts'
    const [{ VoiceEffectRack }, { DEFAULT_VOICE_SETTINGS }] = await Promise.all([
      import(rackModuleUrl),
      import(typesModuleUrl),
    ])
    const context = new OfflineAudioContext(1, 256, 48_000)
    let oscillatorCreations = 0
    let bufferSourceCreations = 0
    const createOscillator = context.createOscillator.bind(context)
    const createBufferSource = context.createBufferSource.bind(context)
    context.createOscillator = () => {
      oscillatorCreations += 1
      return createOscillator()
    }
    context.createBufferSource = () => {
      bufferSourceCreations += 1
      return createBufferSource()
    }
    const input = context.createGain()
    const output = context.createGain()
    const rack = new VoiceEffectRack(context, input, output, false)
    const clean = { ...DEFAULT_VOICE_SETTINGS, mode: 'natural' as const }
    rack.update(clean)
    const cleanMode = rack.activeMode
    const cleanOscillators = oscillatorCreations
    const cleanScenes = bufferSourceCreations
    rack.update({ ...clean, mode: 'robot', mix: 100 })
    const selectedMode = rack.activeMode
    const robotOscillators = oscillatorCreations
    rack.update({ ...clean, mode: 'natural' })
    const returnedToClean = rack.activeMode
    rack.update({ ...clean, mode: 'tank', mix: 0, sceneLevel: 0 })
    const mutedTankMode = rack.activeMode
    const mutedTankScenes = bufferSourceCreations
    rack.update({ ...clean, mode: 'tank', mix: 0, sceneLevel: 25 })
    const activeTankMode = rack.activeMode
    const activeTankScenes = bufferSourceCreations
    rack.dispose()
    return {
      cleanMode,
      cleanOscillators,
      cleanScenes,
      selectedMode,
      robotOscillators,
      returnedToClean,
      mutedTankMode,
      mutedTankScenes,
      activeTankMode,
      activeTankScenes,
    }
  })

  expect(state.cleanMode).toBeNull()
  expect(state.cleanOscillators).toBe(0)
  expect(state.cleanScenes).toBe(0)
  expect(state.selectedMode).toBe('robot')
  expect(state.robotOscillators).toBe(1)
  expect(state.returnedToClean).toBeNull()
  expect(state.mutedTankMode).toBeNull()
  expect(state.mutedTankScenes).toBe(0)
  expect(state.activeTankMode).toBe('tank')
  expect(state.activeTankScenes).toBe(1)
})
