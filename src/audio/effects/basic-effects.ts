import type { VoiceEffectMode } from '../types'
import {
  AudioNodeGroup,
  clamp,
  createOutputBus,
  makeSaturationCurve,
  setTarget,
  type VoiceEffectFactory,
} from './shared'

export const createRobotEffect: VoiceEffectFactory = ({ context, input, settings }) => {
  const nodes = new AudioNodeGroup()
  const modulator = nodes.track(context.createGain())
  const oscillator = nodes.trackSource(context.createOscillator())
  const shaper = nodes.track(context.createWaveShaper())
  const output = createOutputBus(context, nodes)

  modulator.gain.value = 0
  oscillator.type = 'sine'
  shaper.oversample = '2x'
  input.connect(modulator)
  oscillator.connect(modulator.gain)
  modulator.connect(shaper)
  shaper.connect(output)
  oscillator.start()

  const update = (next: typeof settings) => {
    setTarget(oscillator.frequency, clamp(next.robotFrequencyHz, 20, 140), context)
    shaper.curve = makeSaturationCurve(next.robotDrive)
  }
  update(settings)

  return { output, update, dispose: () => nodes.dispose() }
}

export function createRadioEffect(mode: Extract<VoiceEffectMode, 'radio' | 'trench'>): VoiceEffectFactory {
  return ({ context, input, settings }) => {
    const nodes = new AudioNodeGroup()
    const highPass = nodes.track(context.createBiquadFilter())
    const lowPass = nodes.track(context.createBiquadFilter())
    const shaper = nodes.track(context.createWaveShaper())
    const output = createOutputBus(context, nodes)

    highPass.type = 'highpass'
    lowPass.type = 'lowpass'
    shaper.oversample = '2x'
    input.connect(highPass)
    highPass.connect(lowPass)
    lowPass.connect(shaper)
    shaper.connect(output)

    const update = (next: typeof settings) => {
      const maxToneHz = context.sampleRate * 0.45
      setTarget(highPass.frequency, mode === 'trench' ? 380 : 320, context)
      setTarget(
        lowPass.frequency,
        clamp(next.radioToneHz, 1_200, mode === 'trench' ? 2_600 : maxToneHz),
        context,
      )
      shaper.curve = makeSaturationCurve(mode === 'trench' ? 62 : 36)
    }
    update(settings)

    return { output, update, dispose: () => nodes.dispose() }
  }
}

export const createTelephoneEffect: VoiceEffectFactory = ({ context, input, settings }) => {
  const nodes = new AudioNodeGroup()
  const highPass = nodes.track(context.createBiquadFilter())
  const lowPass = nodes.track(context.createBiquadFilter())
  const shaper = nodes.track(context.createWaveShaper())
  const output = createOutputBus(context, nodes)

  highPass.type = 'highpass'
  highPass.frequency.value = 320
  lowPass.type = 'lowpass'
  shaper.oversample = '2x'
  input.connect(highPass)
  highPass.connect(lowPass)
  lowPass.connect(shaper)
  shaper.connect(output)

  const update = (next: typeof settings) => {
    setTarget(lowPass.frequency, clamp(next.toneHz, 1_600, 5_000), context)
    shaper.curve = makeSaturationCurve(12 + next.robotDrive * 0.42)
  }
  update(settings)

  return { output, update, dispose: () => nodes.dispose() }
}

export const createMegaphoneEffect: VoiceEffectFactory = ({ context, input, settings }) => {
  const nodes = new AudioNodeGroup()
  const highPass = nodes.track(context.createBiquadFilter())
  const lowPass = nodes.track(context.createBiquadFilter())
  const presence = nodes.track(context.createBiquadFilter())
  const shaper = nodes.track(context.createWaveShaper())
  const output = createOutputBus(context, nodes)

  highPass.type = 'highpass'
  highPass.frequency.value = 520
  lowPass.type = 'lowpass'
  presence.type = 'peaking'
  presence.frequency.value = 1_450
  presence.Q.value = 0.8
  presence.gain.value = 8
  shaper.oversample = '2x'
  input.connect(highPass)
  highPass.connect(lowPass)
  lowPass.connect(presence)
  presence.connect(shaper)
  shaper.connect(output)

  const update = (next: typeof settings) => {
    setTarget(lowPass.frequency, clamp(next.toneHz, 2_800, 8_000), context)
    shaper.curve = makeSaturationCurve(next.robotDrive)
  }
  update(settings)

  return { output, update, dispose: () => nodes.dispose() }
}

export const createEchoEffect: VoiceEffectFactory = ({ context, input, settings }) => {
  const nodes = new AudioNodeGroup()
  const delay = nodes.track(context.createDelay(0.8))
  const feedback = nodes.track(context.createGain())
  const lowPass = nodes.track(context.createBiquadFilter())
  const output = createOutputBus(context, nodes)

  lowPass.type = 'lowpass'
  delay.connect(feedback)
  feedback.connect(delay)
  delay.connect(lowPass)
  lowPass.connect(output)
  input.connect(delay)

  const update = (next: typeof settings) => {
    const maxToneHz = context.sampleRate * 0.45
    setTarget(delay.delayTime, clamp(next.echoDelayMs, 80, 650) / 1_000, context)
    setTarget(feedback.gain, clamp(next.echoFeedback, 0, 72) / 100, context)
    setTarget(lowPass.frequency, clamp(next.toneHz, 1_600, maxToneHz), context)
  }
  update(settings)

  return { output, update, dispose: () => nodes.dispose() }
}
