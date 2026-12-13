import type { VoiceSettings } from '../types'

export interface VoiceEffectInstance {
  output: AudioNode
  update(settings: VoiceSettings): void
  dispose(): void
}

export interface VoiceEffectFactoryOptions {
  context: BaseAudioContext
  input: AudioNode
  output: AudioNode
  settings: VoiceSettings
  pitchWorkletAvailable: boolean
}

export type VoiceEffectFactory = (options: VoiceEffectFactoryOptions) => VoiceEffectInstance

export class AudioNodeGroup {
  private nodes = new Set<AudioNode>()
  private sources = new Set<AudioScheduledSourceNode>()
  private disposed = false

  track<T extends AudioNode>(node: T) {
    this.nodes.add(node)
    return node
  }

  trackSource<T extends AudioScheduledSourceNode>(source: T) {
    this.nodes.add(source)
    this.sources.add(source)
    return source
  }

  start<T extends AudioScheduledSourceNode>(source: T, when = 0) {
    this.trackSource(source)
    source.start(when)
    return source
  }

  dispose() {
    if (this.disposed) return
    this.disposed = true

    for (const source of this.sources) {
      try { source.stop() } catch { /* A source may already have ended. */ }
    }
    for (const node of this.nodes) {
      try { node.disconnect() } catch { /* Some browsers throw when an already-disconnected node is removed. */ }
    }
    this.sources.clear()
    this.nodes.clear()
  }
}

export function clamp(value: number, min: number, max: number) {
  return Math.max(min, Math.min(max, value))
}

export function setTarget(parameter: AudioParam, value: number, context: BaseAudioContext, timeConstant = 0.04) {
  const now = context.currentTime
  parameter.cancelScheduledValues(now)
  parameter.setTargetAtTime(value, now, timeConstant)
}

export function makeSaturationCurve(amount: number, samples = 1024) {
  const curve = new Float32Array(samples)
  const drive = 1 + clamp(amount, 0, 100) * 0.22
  const normalizer = Math.tanh(drive)
  for (let index = 0; index < samples; index += 1) {
    const x = (index * 2) / (samples - 1) - 1
    curve[index] = Math.tanh(x * drive) / normalizer
  }
  return curve
}

export function createOutputBus(context: BaseAudioContext, group: AudioNodeGroup) {
  return group.track(context.createGain())
}

export function applyMixGain(
  parameter: AudioParam,
  settings: VoiceSettings,
  context: BaseAudioContext,
  timeConstant = 0.025,
) {
  setTarget(parameter, clamp(settings.mix, 0, 100) / 100, context, timeConstant)
}
