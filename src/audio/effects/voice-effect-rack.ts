import type { VoiceEffectMode, VoiceSettings } from '../types'
import { createEchoEffect, createMegaphoneEffect, createRadioEffect, createRobotEffect, createRoomEffect, createTelephoneEffect } from './basic-effects'
import { createBarrelEffect, createTankEffect, createTrenchEffect } from './scene-effects'
import {
  createAlienEffect,
  createAnimeEffect,
  createCartoonEffect,
  createCryingEffect,
  createDuckEffect,
  createGoblinEffect,
  createPitchEffect,
} from './pitch-effects'
import {
  clamp,
  setTarget,
  type VoiceEffectFactory,
  type VoiceEffectInstance,
} from './shared'

const effectFactories: Partial<Record<VoiceEffectMode, VoiceEffectFactory>> = {
  robot: createRobotEffect,
  radio: createRadioEffect('radio'),
  deep: createPitchEffect,
  chipmunk: createPitchEffect,
  cartoon: createCartoonEffect,
  duck: createDuckEffect,
  goblin: createGoblinEffect,
  anime: createAnimeEffect,
  crying: createCryingEffect,
  alien: createAlienEffect,
  telephone: createTelephoneEffect,
  megaphone: createMegaphoneEffect,
  echo: createEchoEffect,
  room: createRoomEffect,
  barrel: createBarrelEffect,
  tank: createTankEffect,
  trench: createTrenchEffect,
}

/**
 * A small, single-active-effect rack. Each factory owns an isolated input-to-output
 * graph, so effects can later be composed by chaining module outputs together.
 * Only the selected module is constructed; a short fade retires the previous
 * module so its sources do not click when the user changes modes.
 */
interface RetiringEffect {
  effect: VoiceEffectInstance
  wetGain: GainNode
  timer: number
}

export class VoiceEffectRack {
  private readonly dryGain: GainNode
  private activeEffect: VoiceEffectInstance | null = null
  private activeWetGain: GainNode | null = null
  private activeSettings: VoiceSettings | null = null
  private retiringEffects = new Set<RetiringEffect>()
  private currentMode: VoiceEffectMode | null = null
  private disposed = false

  constructor(
    private readonly context: BaseAudioContext,
    private readonly input: AudioNode,
    private readonly output: AudioNode,
    private readonly pitchWorkletAvailable = false,
  ) {
    this.dryGain = context.createGain()
    this.dryGain.gain.value = 1
    input.connect(this.dryGain)
    this.dryGain.connect(output)
  }

  get activeMode() {
    return this.currentMode
  }

  update(settings: VoiceSettings) {
    if (this.disposed) return

    const mix = settings.mode === 'natural' ? 0 : clamp(settings.mix, 0, 100) / 100
    const hasAudibleScene = (settings.mode === 'tank' || settings.mode === 'trench') && settings.sceneLevel > 0
    const nextMode = settings.mode === 'natural' || (mix <= 0 && !hasAudibleScene) ? null : settings.mode

    if (nextMode !== this.currentMode) {
      this.releaseActiveEffect(false)
      this.currentMode = nextMode
      if (nextMode) this.createActiveEffect(nextMode, settings)
    } else {
      this.activeEffect?.update(settings)
      if (this.activeEffect) this.activeSettings = { ...settings }
    }

    setTarget(this.dryGain.gain, 1 - mix, this.context)
    if (this.activeWetGain) setTarget(this.activeWetGain.gain, mix, this.context)
  }

  dispose() {
    if (this.disposed) return
    this.disposed = true
    this.releaseActiveEffect(true)
    for (const retirement of this.retiringEffects) {
      window.clearTimeout(retirement.timer)
      retirement.effect.dispose()
      retirement.wetGain.disconnect()
    }
    this.retiringEffects.clear()
    this.currentMode = null
    this.dryGain.disconnect()
  }

  private createActiveEffect(mode: VoiceEffectMode, settings: VoiceSettings) {
    const factory = effectFactories[mode]
    if (!factory) throw new Error(`Неизвестный режим голосового эффекта: ${mode}`)

    const effect = factory({
      context: this.context,
      input: this.input,
      output: this.output,
      settings,
      pitchWorkletAvailable: this.pitchWorkletAvailable,
    })
    const wetGain = this.context.createGain()
    wetGain.gain.value = 0
    effect.output.connect(wetGain)
    wetGain.connect(this.output)
    this.activeEffect = effect
    this.activeWetGain = wetGain
    this.activeSettings = { ...settings }
  }

  private releaseActiveEffect(immediate: boolean) {
    const effect = this.activeEffect
    const wetGain = this.activeWetGain
    const settings = this.activeSettings
    this.activeEffect = null
    this.activeWetGain = null
    this.activeSettings = null

    if (!effect || !wetGain) {
      effect?.dispose()
      wetGain?.disconnect()
      return
    }

    if (!immediate && settings && this.context.state !== 'closed') {
      effect.update({ ...settings, mix: 0, sceneLevel: 0 })
    }
    if (immediate || typeof window === 'undefined' || this.context.state === 'closed') {
      effect.dispose()
      wetGain.disconnect()
      return
    }

    setTarget(wetGain.gain, 0, this.context, 0.008)
    const retirement: RetiringEffect = { effect, wetGain, timer: 0 }
    retirement.timer = window.setTimeout(() => {
      this.retiringEffects.delete(retirement)
      retirement.effect.dispose()
      retirement.wetGain.disconnect()
    }, 80)
    this.retiringEffects.add(retirement)
  }
}
