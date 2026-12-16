import {
  createSceneSamples,
  createShellWhistleSamples,
  createTrenchEventSchedule,
  TRENCH_SCENE_DURATION_SECONDS,
  type SceneAmbience,
  type TrenchEvent,
} from '../scene-audio.mjs'
import type { VoiceSettings } from '../types'
import { clamp, setTarget } from './shared'

interface BufferedAudioClip {
  buffer: AudioBuffer
  peak: number
}

interface TrenchExplosionAudioProfile {
  impact: BufferedAudioClip | null
  rumble: BufferedAudioClip | null
  impactPeak: number
  impactLowpassHz: number
  rumblePeak: number
  rumbleLowpassHz: number
  echoDelaySeconds: number
  echoGain: number
}

interface TrenchAudioAssets {
  gunfire: BufferedAudioClip | null
  gunshot: BufferedAudioClip | null
  whistle: BufferedAudioClip
  explosions: TrenchExplosionAudioProfile[]
}

function makeSceneBuffer(context: BaseAudioContext, scene: SceneAmbience) {
  const samples = createSceneSamples(context.sampleRate, scene)
  const buffer = context.createBuffer(2, samples.left.length, context.sampleRate)
  buffer.getChannelData(0).set(samples.left)
  buffer.getChannelData(1).set(samples.right)
  return buffer
}

function getAudioBufferPeak(buffer: AudioBuffer) {
  let peak = 0
  for (let channelIndex = 0; channelIndex < buffer.numberOfChannels; channelIndex += 1) {
    const channel = buffer.getChannelData(channelIndex)
    for (let frame = 0; frame < channel.length; frame += 1) {
      peak = Math.max(peak, Math.abs(channel[frame] ?? 0))
    }
  }
  return peak
}

function audioClip(buffer: AudioBuffer): BufferedAudioClip {
  return { buffer, peak: getAudioBufferPeak(buffer) }
}

async function decodeSceneAsset(context: BaseAudioContext, url: string) {
  const response = await fetch(url)
  if (!response.ok) throw new Error(`Не удалось загрузить аудиофайл сцены (${response.status}).`)
  return context.decodeAudioData(await response.arrayBuffer())
}

async function loadTrenchAudioAssets(context: BaseAudioContext): Promise<TrenchAudioAssets | null> {
  try {
    const assets = await import('../trench-assets')
    const decodedEntries = await Promise.all(assets.trenchEventUrls.map(async (url) => {
      try {
        return [url, audioClip(await decodeSceneAsset(context, url))] as const
      } catch (error) {
        console.warn('Не удалось загрузить один из звуков сцены «Окоп».', error)
        return [url, null] as const
      }
    }))
    const clipByUrl = new Map<string, BufferedAudioClip | null>(decodedEntries)
    const clipFor = (url: string) => clipByUrl.get(url) ?? null
    const whistleSamples = createShellWhistleSamples(context.sampleRate)
    const whistleBuffer = context.createBuffer(1, whistleSamples.samples.length, context.sampleRate)
    whistleBuffer.getChannelData(0).set(whistleSamples.samples)

    return {
      gunfire: clipFor(assets.trenchGunfireAssetUrl),
      gunshot: clipFor(assets.trenchGunshotAssetUrl),
      whistle: audioClip(whistleBuffer),
      explosions: assets.trenchExplosionProfiles.map((profile) => ({
        impact: clipFor(profile.impactUrl),
        rumble: clipFor(profile.rumbleUrl),
        impactPeak: profile.impactPeak,
        impactLowpassHz: profile.impactLowpassHz,
        rumblePeak: profile.rumblePeak,
        rumbleLowpassHz: profile.rumbleLowpassHz,
        echoDelaySeconds: profile.echoDelaySeconds,
        echoGain: profile.echoGain,
      })),
    }
  } catch (error) {
    console.warn('Не удалось загрузить звуки сцены «Окоп»; останется только фоновое окружение.', error)
    return null
  }
}

export class TankSoundscape {
  private source: AudioBufferSourceNode | null = null
  private gain: GainNode | null = null
  private disposed = false

  constructor(
    private readonly context: BaseAudioContext,
    private readonly output: AudioNode,
  ) {}

  update(settings: VoiceSettings) {
    if (this.disposed) return
    const level = clamp(settings.sceneLevel, 0, 100) / 100
    if (level <= 0) {
      this.stop()
      return
    }

    if (!this.source || !this.gain) {
      const source = this.context.createBufferSource()
      source.buffer = makeSceneBuffer(this.context, 'tank')
      source.loop = true
      const gain = this.context.createGain()
      gain.gain.value = 0
      source.connect(gain)
      gain.connect(this.output)
      source.start()
      this.source = source
      this.gain = gain
    }
    setTarget(this.gain.gain, level * 0.52, this.context, 0.12)
  }

  dispose() {
    this.disposed = true
    this.stop()
  }

  private stop() {
    const source = this.source
    this.source = null
    if (source) {
      try { source.stop() } catch { /* The loop may already have ended. */ }
      source.disconnect()
    }
    this.gain?.disconnect()
    this.gain = null
  }
}

export class TrenchSoundscape {
  private eventGain: GainNode
  private sceneSource: AudioBufferSourceNode | null = null
  private sceneFilter: BiquadFilterNode | null = null
  private sceneGain: GainNode | null = null
  private assets: TrenchAudioAssets | null = null
  private assetsPromise: Promise<TrenchAudioAssets | null> | null = null
  private cycleTimer: number | null = null
  private scheduledSources = new Map<AudioScheduledSourceNode, AudioNode[]>()
  private level = 0
  private disposed = false

  constructor(
    private readonly context: BaseAudioContext,
    private readonly output: AudioNode,
  ) {
    this.eventGain = context.createGain()
    this.eventGain.gain.value = 0
    this.eventGain.connect(output)
  }

  update(settings: VoiceSettings) {
    if (this.disposed) return
    const nextLevel = clamp(settings.sceneLevel, 0, 100) / 100
    const wasActive = this.level > 0
    this.level = nextLevel

    if (nextLevel <= 0) {
      setTarget(this.eventGain.gain, 0, this.context, 0.12)
      if (wasActive) {
        this.stopScene()
        this.stopEvents()
      }
      return
    }

    setTarget(this.eventGain.gain, nextLevel, this.context, 0.12)
    if (this.sceneSource && this.sceneGain) {
      setTarget(this.sceneGain.gain, nextLevel * 0.32, this.context, 0.12)
    } else {
      this.startScene()
    }

    if (!wasActive) {
      if (this.assets) this.scheduleTrenchCycle(this.context, this.context.currentTime + 0.2)
      else this.ensureAssets()
    }
  }

  dispose() {
    if (this.disposed) return
    this.disposed = true
    this.level = 0
    this.stopScene()
    this.stopEvents()
    this.eventGain.disconnect()
  }

  private startScene() {
    const source = this.context.createBufferSource()
    source.buffer = makeSceneBuffer(this.context, 'trench')
    source.loop = true
    const filter = this.context.createBiquadFilter()
    filter.type = 'lowpass'
    filter.frequency.value = 6_500
    const gain = this.context.createGain()
    gain.gain.value = this.level * 0.32
    source.connect(filter)
    filter.connect(gain)
    gain.connect(this.output)
    source.start()
    this.sceneSource = source
    this.sceneFilter = filter
    this.sceneGain = gain
  }

  private stopScene() {
    const source = this.sceneSource
    this.sceneSource = null
    if (source) {
      try { source.stop() } catch { /* The loop may already have ended. */ }
      source.disconnect()
    }
    this.sceneFilter?.disconnect()
    this.sceneFilter = null
    this.sceneGain?.disconnect()
    this.sceneGain = null
  }

  private ensureAssets() {
    if (this.assetsPromise) return
    this.assetsPromise = loadTrenchAudioAssets(this.context).then((assets) => {
      this.assets = assets
      if (!this.disposed && this.level > 0 && assets) {
        this.scheduleTrenchCycle(this.context, this.context.currentTime + 0.2)
      }
      return assets
    })
  }

  private scheduleTrenchCycle(context: BaseAudioContext, requestedStartTime: number) {
    const assets = this.assets
    if (!assets || this.disposed || this.level <= 0) return

    const cycleStartTime = Math.max(requestedStartTime, context.currentTime + 0.15)
    for (const event of createTrenchEventSchedule()) {
      this.scheduleTrenchEvent(context, assets, event, cycleStartTime)
    }

    const nextCycleStartTime = cycleStartTime + TRENCH_SCENE_DURATION_SECONDS
    const schedulingLeadSeconds = 1.25
    const delayMs = Math.max(50, (nextCycleStartTime - schedulingLeadSeconds - context.currentTime) * 1_000)
    this.cycleTimer = window.setTimeout(() => {
      this.cycleTimer = null
      this.scheduleTrenchCycle(context, nextCycleStartTime)
    }, delayMs)
  }

  private scheduleTrenchEvent(
    context: BaseAudioContext,
    assets: TrenchAudioAssets,
    event: TrenchEvent,
    cycleStartTime: number,
  ) {
    const eventTime = cycleStartTime + event.startSeconds
    if (event.kind === 'volley') {
      if (assets.gunshot) this.scheduleTrenchVolley(context, assets.gunshot, event, eventTime)
      return
    }

    if (event.kind === 'gunfire') {
      if (!assets.gunfire) return
      this.scheduleTrenchClip(
        context,
        assets.gunfire,
        eventTime,
        0.16 * event.gain,
        event.pan,
        3_200,
        event.playbackRate,
      )
      this.scheduleTrenchClip(
        context,
        assets.gunfire,
        eventTime + 0.36,
        0.035 * event.gain,
        -event.pan * 0.62,
        1_050,
        event.playbackRate * 0.97,
      )
      return
    }

    const profile = assets.explosions[event.variant] ?? assets.explosions[0]
    if (!profile?.impact) return

    if (event.variant === 3) {
      const whistleStartsLeft = event.pan >= 0
      this.scheduleTrenchClip(
        context,
        assets.whistle,
        eventTime - assets.whistle.buffer.duration * 0.92,
        0.22 * event.gain,
        whistleStartsLeft ? -0.82 : 0.82,
        5_200,
        event.playbackRate,
        whistleStartsLeft ? 0.82 : -0.82,
      )
    }

    this.scheduleTrenchClip(
      context,
      profile.impact,
      eventTime,
      profile.impactPeak * event.gain,
      event.pan,
      profile.impactLowpassHz,
      event.playbackRate,
    )
    this.scheduleTrenchClip(
      context,
      profile.impact,
      eventTime + profile.echoDelaySeconds,
      profile.impactPeak * event.gain * profile.echoGain,
      -event.pan * 0.58,
      profile.impactLowpassHz * 0.62,
      event.playbackRate * 0.98,
    )

    if (profile.rumble) {
      this.scheduleTrenchClip(
        context,
        profile.rumble,
        eventTime + 0.055,
        profile.rumblePeak * event.gain,
        event.pan * 0.38,
        profile.rumbleLowpassHz,
        event.playbackRate * 0.96,
      )
      this.scheduleTrenchClip(
        context,
        profile.rumble,
        eventTime + profile.echoDelaySeconds + 0.08,
        profile.rumblePeak * event.gain * 0.24,
        -event.pan * 0.28,
        Math.min(320, profile.rumbleLowpassHz),
        event.playbackRate * 0.94,
      )
    }
  }

  private scheduleTrenchVolley(
    context: BaseAudioContext,
    clip: BufferedAudioClip,
    event: TrenchEvent,
    eventTime: number,
  ) {
    const shotCount = clamp(event.shotCount ?? 4, 4, 6)
    const cadenceSeconds = clamp(event.cadenceSeconds ?? 0.22, 0.17, 0.29)

    for (let shot = 0; shot < shotCount; shot += 1) {
      const shotJitter = shot === 0 ? 0 : (Math.random() - 0.5) * 0.055
      const progress = shot / Math.max(1, shotCount - 1)
      const shotPan = clamp(
        event.pan + (progress - 0.5) * 0.2 + (Math.random() - 0.5) * 0.1,
        -0.92,
        0.92,
      )
      const shotGain = 0.125 * event.gain * (0.84 + Math.random() * 0.24)
      const shotPlaybackRate = event.playbackRate * (0.93 + Math.random() * 0.13)
      const shotLowpass = 2_400 + Math.random() * 1_200
      const shotTime = eventTime + shot * cadenceSeconds + shotJitter

      this.scheduleTrenchClip(
        context,
        clip,
        shotTime,
        shotGain,
        shotPan,
        shotLowpass,
        shotPlaybackRate,
      )

      if (shot === 0 || shot === shotCount - 1) {
        this.scheduleTrenchClip(
          context,
          clip,
          shotTime + 0.28 + Math.random() * 0.11,
          shotGain * 0.18,
          -shotPan * 0.58,
          850,
          shotPlaybackRate * 0.96,
        )
      }
    }
  }

  private scheduleTrenchClip(
    context: BaseAudioContext,
    clip: BufferedAudioClip,
    requestedStartTime: number,
    targetPeak: number,
    pan: number,
    lowpassHz: number,
    playbackRate: number,
    panEnd?: number,
  ) {
    if (this.level <= 0 || clip.peak < 0.000001 || targetPeak <= 0) return

    const startTime = Math.max(requestedStartTime, context.currentTime + 0.005)
    const source = context.createBufferSource()
    const rate = clamp(playbackRate, 0.8, 1.2)
    source.buffer = clip.buffer
    source.playbackRate.setValueAtTime(rate, startTime)
    const lowpass = context.createBiquadFilter()
    lowpass.type = 'lowpass'
    lowpass.frequency.setValueAtTime(clamp(lowpassHz, 200, context.sampleRate * 0.45), startTime)
    lowpass.Q.value = 0.72
    const stereoPanner = context.createStereoPanner()
    stereoPanner.pan.setValueAtTime(clamp(pan, -1, 1), startTime)
    if (panEnd !== undefined) {
      stereoPanner.pan.linearRampToValueAtTime(
        clamp(panEnd, -1, 1),
        startTime + clip.buffer.duration / rate,
      )
    }
    const gain = context.createGain()
    gain.gain.setValueAtTime(Math.min(8, targetPeak / clip.peak), startTime)

    source.connect(lowpass)
    lowpass.connect(stereoPanner)
    stereoPanner.connect(gain)
    gain.connect(this.eventGain)
    const nodes = [lowpass, stereoPanner, gain]
    this.scheduledSources.set(source, nodes)
    source.onended = () => {
      this.scheduledSources.delete(source)
      source.disconnect()
      for (const node of nodes) node.disconnect()
    }

    try {
      source.start(startTime)
    } catch {
      source.onended = null
      this.scheduledSources.delete(source)
      source.disconnect()
      for (const node of nodes) node.disconnect()
    }
  }

  private stopEvents() {
    if (this.cycleTimer !== null) {
      window.clearTimeout(this.cycleTimer)
      this.cycleTimer = null
    }

    for (const [source, nodes] of this.scheduledSources) {
      source.onended = null
      try { source.stop() } catch { /* The event may have already ended. */ }
      source.disconnect()
      for (const node of nodes) node.disconnect()
    }
    this.scheduledSources.clear()
  }
}
