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
      const drive = clamp(settings.robotDrive, 0, 100)
      const vibratoCents = settings.mode === 'crying'
        ? clamp(settings.cryingIntensity, 0, 100) * 0.7
        : settings.mode === 'duck' || settings.mode === 'cartoon'
          ? drive * 0.34
          : settings.mode === 'goblin'
            ? drive * 0.12
            : 0
      const vibratoRateHz = settings.mode === 'crying'
        ? 4.2 + clamp(settings.cryingIntensity, 0, 100) / 100 * 2.3
        : settings.mode === 'duck'
          ? 5.6
          : settings.mode === 'cartoon'
            ? 6.4
            : settings.mode === 'goblin'
              ? 2.2
              : 5
      worklet.parameters.get('semitones')?.setTargetAtTime(pitchSemitones, now, 0.04)
      worklet.parameters.get('vibratoCents')?.setTargetAtTime(vibratoCents, now, 0.04)
      worklet.parameters.get('vibratoRateHz')?.setTargetAtTime(vibratoRateHz, now, 0.04)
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

export const createCartoonEffect: VoiceEffectFactory = ({ context, input, settings, pitchWorkletAvailable }) => {
  const nodes = new AudioNodeGroup()
  const pitch = createPitchStage(context, input, nodes, pitchWorkletAvailable)
  const highPass = nodes.track(context.createBiquadFilter())
  const body = nodes.track(context.createBiquadFilter())
  const formant = nodes.track(context.createBiquadFilter())
  const presence = nodes.track(context.createBiquadFilter())
  const air = nodes.track(context.createBiquadFilter())
  const shaper = nodes.track(context.createWaveShaper())
  const slapback = nodes.track(context.createDelay(0.09))
  const slapbackGain = nodes.track(context.createGain())
  const output = createOutputBus(context, nodes)

  highPass.type = 'highpass'
  highPass.frequency.value = 165
  highPass.Q.value = 0.72
  body.type = 'peaking'
  body.frequency.value = 420
  body.Q.value = 0.85
  body.gain.value = -2.4
  formant.type = 'peaking'
  formant.frequency.value = 1_250
  formant.Q.value = 0.95
  formant.gain.value = 3.1
  presence.type = 'peaking'
  presence.frequency.value = 2_650
  presence.Q.value = 1.05
  presence.gain.value = 4.1
  air.type = 'highshelf'
  air.frequency.value = 4_600
  air.gain.value = 2.2
  shaper.oversample = '2x'
  slapback.delayTime.value = 0.058
  slapbackGain.gain.value = 0.08

  pitch.output.connect(highPass)
  highPass.connect(body)
  body.connect(formant)
  formant.connect(presence)
  presence.connect(air)
  air.connect(shaper)
  shaper.connect(output)
  shaper.connect(slapback)
  slapback.connect(slapbackGain)
  slapbackGain.connect(output)

  const update = (next: VoiceSettings) => {
    pitch.update(next)
    const bounce = clamp(next.robotDrive, 0, 100) / 100
    setTarget(slapback.delayTime, 0.045 + bounce * 0.03, context)
    setTarget(slapbackGain.gain, 0.025 + bounce * 0.15, context)
    setTarget(presence.gain, 2.8 + bounce * 2.4, context)
    shaper.curve = makeSaturationCurve(8 + bounce * 18)
  }
  update(settings)

  return { output, update, dispose: () => nodes.dispose() }
}

export const createDuckEffect: VoiceEffectFactory = ({ context, input, settings, pitchWorkletAvailable }) => {
  const nodes = new AudioNodeGroup()
  const pitch = createPitchStage(context, input, nodes, pitchWorkletAvailable)
  const quackGain = nodes.track(context.createGain())
  const oscillator = nodes.trackSource(context.createOscillator())
  const quackDepth = nodes.track(context.createGain())
  const highPass = nodes.track(context.createBiquadFilter())
  const body = nodes.track(context.createBiquadFilter())
  const nasal = nodes.track(context.createBiquadFilter())
  const beak = nodes.track(context.createBiquadFilter())
  const output = createOutputBus(context, nodes)

  quackGain.gain.value = 1
  oscillator.type = 'sine'
  oscillator.frequency.value = 5.5
  quackDepth.gain.value = 0
  highPass.type = 'highpass'
  highPass.frequency.value = 190
  highPass.Q.value = 0.72
  body.type = 'peaking'
  body.frequency.value = 820
  body.Q.value = 0.95
  body.gain.value = 2.3
  nasal.type = 'peaking'
  nasal.frequency.value = 1_720
  nasal.Q.value = 1.25
  nasal.gain.value = 4.2
  beak.type = 'peaking'
  beak.frequency.value = 2_780
  beak.Q.value = 1.05
  beak.gain.value = 4.1

  pitch.output.connect(quackGain)
  oscillator.connect(quackDepth)
  quackDepth.connect(quackGain.gain)
  quackGain.connect(highPass)
  highPass.connect(body)
  body.connect(nasal)
  nasal.connect(beak)
  beak.connect(output)
  oscillator.start()

  const update = (next: VoiceSettings) => {
    pitch.update(next)
    const quack = clamp(next.robotDrive, 0, 100) / 100
    setTarget(oscillator.frequency, 4.7 + quack * 2.1, context)
    setTarget(quackDepth.gain, quack * 0.12, context)
    setTarget(body.gain, 2 + quack * 1.3, context)
    setTarget(nasal.gain, 3.2 + quack * 2.1, context)
    setTarget(beak.gain, 3.1 + quack * 2.1, context)
  }
  update(settings)

  return { output, update, dispose: () => nodes.dispose() }
}

export const createGoblinEffect: VoiceEffectFactory = ({ context, input, settings, pitchWorkletAvailable }) => {
  const nodes = new AudioNodeGroup()
  const pitch = createPitchStage(context, input, nodes, pitchWorkletAvailable)
  const highPass = nodes.track(context.createBiquadFilter())
  const chest = nodes.track(context.createBiquadFilter())
  const growl = nodes.track(context.createBiquadFilter())
  const rasp = nodes.track(context.createBiquadFilter())
  const lowPass = nodes.track(context.createBiquadFilter())
  const shaper = nodes.track(context.createWaveShaper())
  const output = createOutputBus(context, nodes)

  highPass.type = 'highpass'
  highPass.frequency.value = 62
  highPass.Q.value = 0.72
  chest.type = 'peaking'
  chest.frequency.value = 245
  chest.Q.value = 0.85
  chest.gain.value = 4.2
  growl.type = 'peaking'
  growl.frequency.value = 680
  growl.Q.value = 1.25
  growl.gain.value = 5.1
  rasp.type = 'peaking'
  rasp.frequency.value = 1_420
  rasp.Q.value = 1.35
  rasp.gain.value = 3.4
  lowPass.type = 'lowpass'
  lowPass.frequency.value = 3_100
  lowPass.Q.value = 0.75
  shaper.oversample = '2x'

  pitch.output.connect(highPass)
  highPass.connect(chest)
  chest.connect(growl)
  growl.connect(rasp)
  rasp.connect(lowPass)
  lowPass.connect(shaper)
  shaper.connect(output)

  const update = (next: VoiceSettings) => {
    pitch.update(next)
    const raspiness = clamp(next.robotDrive, 0, 100) / 100
    setTarget(chest.gain, 3.2 + raspiness * 2.2, context)
    setTarget(growl.gain, 4 + raspiness * 3, context)
    setTarget(rasp.gain, 2.2 + raspiness * 3.2, context)
    setTarget(lowPass.frequency, 3_500 - raspiness * 900, context)
    shaper.curve = makeSaturationCurve(18 + raspiness * 48)
  }
  update(settings)

  return { output, update, dispose: () => nodes.dispose() }
}
