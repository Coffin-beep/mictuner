import type { VoiceEffectFactory, VoiceEffectInstance } from './shared'
import { AudioNodeGroup, clamp, createOutputBus, makeSaturationCurve, setTarget } from './shared'
import { createRadioEffect } from './basic-effects'
import { TankSoundscape, TrenchSoundscape } from './scene-soundscapes'

export const createBarrelEffect: VoiceEffectFactory = ({ context, input, settings }) => {
  const nodes = new AudioNodeGroup()
  const highPass = nodes.track(context.createBiquadFilter())
  const lowPass = nodes.track(context.createBiquadFilter())
  const body = nodes.track(context.createBiquadFilter())
  const resonance = nodes.track(context.createBiquadFilter())
  const upperResonance = nodes.track(context.createBiquadFilter())
  const reflectionDelay = nodes.track(context.createDelay(0.03))
  const reflectionGain = nodes.track(context.createGain())
  const reflectionDelay2 = nodes.track(context.createDelay(0.04))
  const reflectionGain2 = nodes.track(context.createGain())
  const output = createOutputBus(context, nodes)

  highPass.type = 'highpass'
  highPass.frequency.value = 135
  highPass.Q.value = 0.72
  lowPass.type = 'lowpass'
  lowPass.frequency.value = 2_400
  lowPass.Q.value = 0.82
  body.type = 'peaking'
  body.frequency.value = 300
  body.Q.value = 0.95
  body.gain.value = 2.5
  resonance.type = 'peaking'
  resonance.frequency.value = 690
  resonance.Q.value = 2
  resonance.gain.value = 5
  upperResonance.type = 'peaking'
  upperResonance.frequency.value = 1_380
  upperResonance.Q.value = 1.55
  upperResonance.gain.value = 2.8
  reflectionDelay.delayTime.value = 0.011
  reflectionGain.gain.value = 0.14
  reflectionDelay2.delayTime.value = 0.018
  reflectionGain2.gain.value = 0.075

  input.connect(highPass)
  highPass.connect(lowPass)
  lowPass.connect(body)
  body.connect(resonance)
  resonance.connect(upperResonance)
  upperResonance.connect(output)
  upperResonance.connect(reflectionDelay)
  reflectionDelay.connect(reflectionGain)
  reflectionGain.connect(output)
  upperResonance.connect(reflectionDelay2)
  reflectionDelay2.connect(reflectionGain2)
  reflectionGain2.connect(output)

  const update = (next: typeof settings) => {
    const maxToneHz = context.sampleRate * 0.45
    const resonanceAmount = clamp(next.robotDrive, 0, 100)
    setTarget(lowPass.frequency, clamp(next.toneHz, 1_200, maxToneHz), context)
    setTarget(resonance.Q, 1.35 + resonanceAmount / 65, context)
    setTarget(resonance.gain, 2.5 + resonanceAmount * 0.075, context)
    setTarget(upperResonance.frequency, Math.min(maxToneHz, 1_100 + resonanceAmount * 5), context)
    setTarget(upperResonance.gain, 1.8 + resonanceAmount * 0.035, context)
    setTarget(reflectionDelay2.delayTime, 0.016 + resonanceAmount / 20_000, context)
  }
  update(settings)

  return { output, update, dispose: () => nodes.dispose() }
}

export const createTankEffect: VoiceEffectFactory = ({ context, input, output: destination, settings }) => {
  const nodes = new AudioNodeGroup()
  const highPass = nodes.track(context.createBiquadFilter())
  const lowPass = nodes.track(context.createBiquadFilter())
  const body = nodes.track(context.createBiquadFilter())
  const intercomResonance = nodes.track(context.createBiquadFilter())
  const vibrationGain = nodes.track(context.createGain())
  const vibrationOscillator = nodes.trackSource(context.createOscillator())
  const vibrationDepth = nodes.track(context.createGain())
  const shaper = nodes.track(context.createWaveShaper())
  const reflectionDelay = nodes.track(context.createDelay(0.08))
  const reflectionGain = nodes.track(context.createGain())
  const output = createOutputBus(context, nodes)
  const soundscape = new TankSoundscape(context, destination)

  highPass.type = 'highpass'
  highPass.frequency.value = 185
  highPass.Q.value = 0.72
  lowPass.type = 'lowpass'
  lowPass.frequency.value = 2_850
  lowPass.Q.value = 0.78
  body.type = 'peaking'
  body.frequency.value = 360
  body.Q.value = 0.9
  body.gain.value = 2.5
  intercomResonance.type = 'peaking'
  intercomResonance.frequency.value = 1_080
  intercomResonance.Q.value = 1.25
  intercomResonance.gain.value = 2.2
  vibrationGain.gain.value = 0.985
  vibrationOscillator.type = 'sine'
  vibrationOscillator.frequency.value = 38
  vibrationDepth.gain.value = 0.014
  shaper.curve = makeSaturationCurve(34)
  shaper.oversample = '2x'
  reflectionDelay.delayTime.value = 0.023
  reflectionGain.gain.value = 0.055

  input.connect(highPass)
  highPass.connect(lowPass)
  lowPass.connect(body)
  body.connect(intercomResonance)
  intercomResonance.connect(vibrationGain)
  vibrationOscillator.connect(vibrationDepth)
  vibrationDepth.connect(vibrationGain.gain)
  vibrationGain.connect(shaper)
  shaper.connect(output)
  shaper.connect(reflectionDelay)
  reflectionDelay.connect(reflectionGain)
  reflectionGain.connect(output)
  vibrationOscillator.start()

  const update = (next: typeof settings) => {
    shaper.curve = makeSaturationCurve(30 + next.robotDrive * 0.12)
    soundscape.update(next)
  }
  update(settings)

  return {
    output,
    update,
    dispose: () => {
      soundscape.dispose()
      nodes.dispose()
    },
  }
}

export const createTrenchEffect: VoiceEffectFactory = ({ context, input, output: destination, settings }) => {
  const radio = createRadioEffect('trench')({ context, input, output: destination, settings, pitchWorkletAvailable: false })
  const soundscape = new TrenchSoundscape(context, destination)
  const update = (next: typeof settings) => {
    radio.update(next)
    soundscape.update(next)
  }

  update(settings)
  return {
    output: radio.output,
    update,
    dispose: () => {
      soundscape.dispose()
      radio.dispose()
    },
  } satisfies VoiceEffectInstance
}
