import type { VoiceSettings } from '../types'
import {
  AudioNodeGroup,
  clamp,
  createOutputBus,
  makeSaturationCurve,
  setTarget,
  type VoiceEffectFactory,
} from './shared'

type PitchStage = {
  output: AudioNode
  update(settings: VoiceSettings): void
}

function createPitchStage(
  context: BaseAudioContext,
  input: AudioNode,
  nodes: AudioNodeGroup,
  pitchWorkletAvailable: boolean,
): PitchStage {
  let output: AudioNode | undefined
  let fallback: BiquadFilterNode | null = null
  let worklet: AudioWorkletNode | null = null

  if (pitchWorkletAvailable && typeof AudioWorkletNode !== 'undefined') {
    try {
      worklet = nodes.track(new AudioWorkletNode(context as AudioContext, 'mictune-pitch-shifter', {
        numberOfInputs: 1,
        numberOfOutputs: 1,
        outputChannelCount: [2],
        channelCount: 2,
        channelCountMode: 'max',
      }))
      output = worklet
    } catch {
      worklet = null
    }
  }

  if (!output) {
    fallback = nodes.track(context.createBiquadFilter())
    fallback.type = 'lowshelf'
    fallback.frequency.value = 180
    fallback.gain.value = 4
    output = fallback
  }

  input.connect(output)

  const update = (settings: VoiceSettings) => {
    const pitchSemitones = clamp(settings.pitchSemitones, -12, 12)
    if (worklet) {
      const now = context.currentTime
      worklet.parameters.get('semitones')?.setTargetAtTime(pitchSemitones, now, 0.04)
      worklet.parameters.get('vibratoCents')?.setTargetAtTime(
        settings.mode === 'crying' ? clamp(settings.cryingIntensity, 0, 100) * 0.7 : 0,
        now,
        0.04,
      )
      worklet.parameters.get('vibratoRateHz')?.setTargetAtTime(
        4.2 + clamp(settings.cryingIntensity, 0, 100) / 100 * 2.3,
        now,
        0.04,
      )
    }
    if (fallback) {
      fallback.type = pitchSemitones < 0 ? 'lowshelf' : 'highshelf'
      setTarget(fallback.gain, clamp(Math.abs(pitchSemitones) * 0.55, 0, 9), context)
    }
  }
  return { output, update }
}

export const createPitchEffect: VoiceEffectFactory = ({ context, input, settings, pitchWorkletAvailable }) => {
  const nodes = new AudioNodeGroup()
  const pitch = createPitchStage(context, input, nodes, pitchWorkletAvailable)
  const output = createOutputBus(context, nodes)
  pitch.output.connect(output)

  const update = (next: VoiceSettings) => pitch.update(next)
  update(settings)
  return { output, update, dispose: () => nodes.dispose() }
}

export const createAnimeEffect: VoiceEffectFactory = ({ context, input, settings, pitchWorkletAvailable }) => {
  const nodes = new AudioNodeGroup()
  const pitch = createPitchStage(context, input, nodes, pitchWorkletAvailable)
  const highPass = nodes.track(context.createBiquadFilter())
  const body = nodes.track(context.createBiquadFilter())
  const formant = nodes.track(context.createBiquadFilter())
  const presence = nodes.track(context.createBiquadFilter())
  const air = nodes.track(context.createBiquadFilter())
  const output = createOutputBus(context, nodes)

  highPass.type = 'highpass'
  highPass.frequency.value = 155
  highPass.Q.value = 0.72
  body.type = 'peaking'
  body.frequency.value = 390
  body.Q.value = 0.78
  body.gain.value = -3.8
  formant.type = 'peaking'
  formant.Q.value = 0.92
  formant.gain.value = 5.4
  presence.type = 'peaking'
  presence.Q.value = 0.88
  presence.gain.value = 5.2
  air.type = 'highshelf'
  air.gain.value = 3.8

  pitch.output.connect(highPass)
  highPass.connect(body)
  body.connect(formant)
  formant.connect(presence)
  presence.connect(air)
  air.connect(output)

  const update = (next: VoiceSettings) => {
    pitch.update(next)
    const maxToneHz = context.sampleRate * 0.45
    const formantRatio = 2 ** (clamp(next.formantShiftSemitones, -6, 6) / 12)
    setTarget(formant.frequency, Math.min(maxToneHz, 2_150 * formantRatio), context)
    setTarget(presence.frequency, Math.min(maxToneHz, 3_450 * formantRatio), context)
    setTarget(air.frequency, Math.min(maxToneHz, Math.max(4_500, next.toneHz)), context)
  }
  update(settings)

  return { output, update, dispose: () => nodes.dispose() }
}

export const createCryingEffect: VoiceEffectFactory = ({ context, input, settings, pitchWorkletAvailable }) => {
  const nodes = new AudioNodeGroup()
  const pitch = createPitchStage(context, input, nodes, pitchWorkletAvailable)
  const tremolo = nodes.track(context.createGain())
  const oscillator = nodes.trackSource(context.createOscillator())
  const depth = nodes.track(context.createGain())
  const highPass = nodes.track(context.createBiquadFilter())
  const body = nodes.track(context.createBiquadFilter())
  const nasal = nodes.track(context.createBiquadFilter())
  const formant = nodes.track(context.createBiquadFilter())
  const air = nodes.track(context.createBiquadFilter())
  const output = createOutputBus(context, nodes)

  tremolo.gain.value = 1
  oscillator.type = 'sine'
  oscillator.frequency.value = 5.5
  depth.gain.value = 0
  highPass.type = 'highpass'
  highPass.frequency.value = 175
  highPass.Q.value = 0.72
  body.type = 'peaking'
  body.frequency.value = 480
  body.Q.value = 0.85
  body.gain.value = -1.8
  nasal.type = 'peaking'
  nasal.frequency.value = 1_450
  nasal.Q.value = 1.1
  formant.type = 'peaking'
  formant.frequency.value = 2_850
  formant.Q.value = 0.9
  air.type = 'highshelf'
  air.frequency.value = 5_400
  pitch.output.connect(tremolo)
  oscillator.connect(depth)
  depth.connect(tremolo.gain)
  tremolo.connect(highPass)
  highPass.connect(body)
  body.connect(nasal)
  nasal.connect(formant)
  formant.connect(air)
  air.connect(output)
  oscillator.start()

  const update = (next: VoiceSettings) => {
    pitch.update(next)
    const intensity = clamp(next.cryingIntensity, 0, 100) / 100
    setTarget(depth.gain, intensity * 0.22, context)
    setTarget(oscillator.frequency, 4.2 + intensity * 2.3, context)
    setTarget(nasal.gain, 2.4 + intensity * 1.8, context)
    setTarget(formant.gain, 1.2 + intensity * 1.8, context)
    setTarget(air.gain, 0.8 + intensity * 2.1, context)
  }
  update(settings)

  return { output, update, dispose: () => nodes.dispose() }
}

export const createAlienEffect: VoiceEffectFactory = ({ context, input, settings, pitchWorkletAvailable }) => {
  const nodes = new AudioNodeGroup()
  const pitch = createPitchStage(context, input, nodes, pitchWorkletAvailable)
  const modulator = nodes.track(context.createGain())
  const oscillator = nodes.trackSource(context.createOscillator())
  const shaper = nodes.track(context.createWaveShaper())
  const output = createOutputBus(context, nodes)

  modulator.gain.value = 0
  oscillator.type = 'sine'
  oscillator.frequency.value = 38
  shaper.oversample = '2x'
  pitch.output.connect(modulator)
  oscillator.connect(modulator.gain)
  modulator.connect(shaper)
  shaper.connect(output)
  oscillator.start()

  const update = (next: VoiceSettings) => {
    pitch.update(next)
    setTarget(oscillator.frequency, clamp(next.robotFrequencyHz * 0.78, 20, 140), context)
    shaper.curve = makeSaturationCurve(clamp(next.robotDrive + 18, 0, 100))
  }
  update(settings)

  return { output, update, dispose: () => nodes.dispose() }
}
