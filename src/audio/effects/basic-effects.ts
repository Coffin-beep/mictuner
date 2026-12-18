import type { VoiceEffectMode } from '../types'
import { getRoomReverbParameters } from '../room-reverb.mjs'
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

function createAllpassDiffuser(
  context: BaseAudioContext,
  nodes: AudioNodeGroup,
  input: AudioNode,
  delaySeconds: number,
  coefficient: number,
) {
  const delay = nodes.track(context.createDelay(0.03))
  const feedback = nodes.track(context.createGain())
  const feedForward = nodes.track(context.createGain())
  const direct = nodes.track(context.createGain())
  const output = nodes.track(context.createGain())

  delay.delayTime.value = delaySeconds
  feedback.gain.value = coefficient
  feedForward.gain.value = 1
  direct.gain.value = -coefficient

  input.connect(feedForward)
  feedForward.connect(delay)
  input.connect(direct)
  direct.connect(output)
  delay.connect(feedback)
  feedback.connect(delay)
  delay.connect(output)
  return output
}

export const createRoomEffect: VoiceEffectFactory = ({ context, input, settings }) => {
  const nodes = new AudioNodeGroup()
  const highPass = nodes.track(context.createBiquadFilter())
  const output = createOutputBus(context, nodes)
  const baseDelayTimes = [0.0297, 0.0371, 0.0411, 0.0437]
  const feedbackRatios = [0.97, 0.92, 0.95, 0.9]
  const panPositions = [-0.76, 0.76, -0.32, 0.32]

  highPass.type = 'highpass'
  highPass.frequency.value = 145
  input.connect(highPass)

  const firstDiffuser = createAllpassDiffuser(context, nodes, highPass, 0.0051, 0.48)
  const diffusedInput = createAllpassDiffuser(context, nodes, firstDiffuser, 0.0017, 0.42)
  const combs = baseDelayTimes.map((baseDelayTime, index) => {
    const delay = nodes.track(context.createDelay(0.1))
    const damping = nodes.track(context.createBiquadFilter())
    const feedback = nodes.track(context.createGain())
    const panner = nodes.track(context.createStereoPanner())
    const tapGain = nodes.track(context.createGain())

    damping.type = 'lowpass'
    panner.pan.value = panPositions[index] ?? 0
    tapGain.gain.value = 0.21
    diffusedInput.connect(delay)
    delay.connect(damping)
    damping.connect(feedback)
    feedback.connect(delay)
    delay.connect(panner)
    panner.connect(tapGain)
    tapGain.connect(output)

    return { baseDelayTime, delay, damping, feedback, feedbackRatio: feedbackRatios[index] ?? 1 }
  })

  const update = (next: typeof settings) => {
    const { delayScale, feedbackGain, dampingHz } = getRoomReverbParameters(next.roomSize)
    for (const comb of combs) {
      setTarget(comb.delay.delayTime, comb.baseDelayTime * delayScale, context, 0.08)
      setTarget(comb.feedback.gain, feedbackGain * comb.feedbackRatio, context, 0.08)
      setTarget(comb.damping.frequency, dampingHz, context, 0.08)
    }
  }
  update(settings)

  return { output, update, dispose: () => nodes.dispose() }
}
