import {
  DEFAULT_CAPTURE_SETTINGS,
  DEFAULT_SETTINGS,
  DEFAULT_VOICE_SETTINGS,
  EMPTY_METER,
  type AudioInputDevice,
  type AudioMeterSnapshot,
  type AudioOutputDevice,
  type CaptureSettings,
  type ProcessingSettings,
  type VoiceSettings,
} from './types'
import {
  createSceneSamples,
  createShellWhistleSamples,
  createTrenchEventSchedule,
  TRENCH_SCENE_DURATION_SECONDS,
  type SceneAmbience,
  type TrenchEvent,
} from './scene-audio.mjs'
import { getMonitoringGains, hasSeparateMonitorOutput, normalizeMonitorVolume } from './monitor-routing.mjs'

const dbToGain = (db: number) => Math.pow(10, db / 20)
const toDb = (amplitude: number) => (amplitude > 0.000001 ? 20 * Math.log10(amplitude) : Number.NEGATIVE_INFINITY)

function makeSaturationCurve(amount: number, samples = 1024) {
  const curve = new Float32Array(samples)
  const drive = 1 + Math.max(0, Math.min(100, amount)) * 0.22
  const normalizer = Math.tanh(drive)
  for (let index = 0; index < samples; index += 1) {
    const x = (index * 2) / (samples - 1) - 1
    curve[index] = Math.tanh(x * drive) / normalizer
  }
  return curve
}

function readLevel(data: Float32Array) {
  let squareSum = 0
  let peak = 0
  for (let i = 0; i < data.length; i += 1) {
    const sample = data[i] ?? 0
    squareSum += sample * sample
    peak = Math.max(peak, Math.abs(sample))
  }
  const rms = Math.sqrt(squareSum / Math.max(1, data.length))
  return { rmsDb: toDb(rms), peakDb: toDb(peak) }
}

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

async function decodeSceneAsset(context: AudioContext, url: string) {
  const response = await fetch(url)
  if (!response.ok) throw new Error(`Не удалось загрузить аудиофайл сцены (${response.status}).`)
  return context.decodeAudioData(await response.arrayBuffer())
}

async function loadTrenchAudioAssets(context: AudioContext): Promise<TrenchAudioAssets | null> {
  try {
    const assets = await import('./trench-assets')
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

async function makeSceneBuffer(context: AudioContext, scene: SceneAmbience) {
  const samples = createSceneSamples(context.sampleRate, scene)
  const buffer = context.createBuffer(2, samples.left.length, context.sampleRate)
  buffer.getChannelData(0).set(samples.left)
  buffer.getChannelData(1).set(samples.right)
  return buffer
}

export class AudioEngine {
  private context: AudioContext | null = null
  private stream: MediaStream | null = null
  private source: MediaStreamAudioSourceNode | null = null
  private inputGain: GainNode | null = null
  private inputAnalyser: AnalyserNode | null = null
  private outputAnalyser: AnalyserNode | null = null
  private gate: GainNode | null = null
  private lowCut: BiquadFilterNode | null = null
  private lowEq: BiquadFilterNode | null = null
  private bodyEq: BiquadFilterNode | null = null
  private presenceEq: BiquadFilterNode | null = null
  private airEq: BiquadFilterNode | null = null
  private compressor: DynamicsCompressorNode | null = null
  private voiceDryGain: GainNode | null = null
  private robotModulator: GainNode | null = null
  private robotOscillator: OscillatorNode | null = null
  private robotShaper: WaveShaperNode | null = null
  private robotWetGain: GainNode | null = null
  private radioHighPass: BiquadFilterNode | null = null
  private radioLowPass: BiquadFilterNode | null = null
  private radioShaper: WaveShaperNode | null = null
  private radioWetGain: GainNode | null = null
  private tankHighPass: BiquadFilterNode | null = null
  private tankLowPass: BiquadFilterNode | null = null
  private tankBody: BiquadFilterNode | null = null
  private tankIntercomResonance: BiquadFilterNode | null = null
  private tankVibrationGain: GainNode | null = null
  private tankVibrationOscillator: OscillatorNode | null = null
  private tankVibrationDepth: GainNode | null = null
  private tankShaper: WaveShaperNode | null = null
  private tankWetGain: GainNode | null = null
  private tankReflectionDelay: DelayNode | null = null
  private tankReflectionGain: GainNode | null = null
  private barrelHighPass: BiquadFilterNode | null = null
  private barrelLowPass: BiquadFilterNode | null = null
  private barrelBody: BiquadFilterNode | null = null
  private barrelResonance: BiquadFilterNode | null = null
  private barrelUpperResonance: BiquadFilterNode | null = null
  private barrelReflectionDelay: DelayNode | null = null
  private barrelReflectionGain: GainNode | null = null
  private barrelReflectionDelay2: DelayNode | null = null
  private barrelReflectionGain2: GainNode | null = null
  private barrelWetGain: GainNode | null = null
  private tankSceneSource: AudioBufferSourceNode | null = null
  private tankSceneGain: GainNode | null = null
  private trenchSceneSource: AudioBufferSourceNode | null = null
  private trenchSceneFilter: BiquadFilterNode | null = null
  private trenchSceneGain: GainNode | null = null
  private trenchEventGain: GainNode | null = null
  private trenchAudioAssets: TrenchAudioAssets | null = null
  private trenchCycleTimer: number | null = null
  private trenchScheduledSources = new Map<AudioScheduledSourceNode, AudioNode[]>()
  private pitchShifter: AudioWorkletNode | null = null
  private pitchFallback: BiquadFilterNode | null = null
  private pitchWetGain: GainNode | null = null
  private animeHighPass: BiquadFilterNode | null = null
  private animeBody: BiquadFilterNode | null = null
  private animeFormant: BiquadFilterNode | null = null
  private animePresence: BiquadFilterNode | null = null
  private animeAir: BiquadFilterNode | null = null
  private animeWetGain: GainNode | null = null
  private cryingTremolo: GainNode | null = null
  private cryingOscillator: OscillatorNode | null = null
  private cryingDepth: GainNode | null = null
  private cryingHighPass: BiquadFilterNode | null = null
  private cryingBody: BiquadFilterNode | null = null
  private cryingNasal: BiquadFilterNode | null = null
  private cryingFormant: BiquadFilterNode | null = null
  private cryingAir: BiquadFilterNode | null = null
  private cryingWetGain: GainNode | null = null
  private telephoneHighPass: BiquadFilterNode | null = null
  private telephoneLowPass: BiquadFilterNode | null = null
  private telephoneShaper: WaveShaperNode | null = null
  private telephoneWetGain: GainNode | null = null
  private megaphoneHighPass: BiquadFilterNode | null = null
  private megaphoneLowPass: BiquadFilterNode | null = null
  private megaphonePresence: BiquadFilterNode | null = null
  private megaphoneShaper: WaveShaperNode | null = null
  private megaphoneWetGain: GainNode | null = null
  private echoDelay: DelayNode | null = null
  private echoFeedbackGain: GainNode | null = null
  private echoLowPass: BiquadFilterNode | null = null
  private echoWetGain: GainNode | null = null
  private alienModulator: GainNode | null = null
  private alienOscillator: OscillatorNode | null = null
  private alienShaper: WaveShaperNode | null = null
  private alienWetGain: GainNode | null = null
  private processedPathGain: GainNode | null = null
  private bypassPathGain: GainNode | null = null
  private bypassEnabled = false
  private outputGain: GainNode | null = null
  private masterLimiter: DynamicsCompressorNode | null = null
  private outputRouteGain: GainNode | null = null
  private monitorGain: GainNode | null = null
  private monitorDestination: MediaStreamAudioDestinationNode | null = null
  private monitorAudioElement: HTMLAudioElement | null = null
  private outputDeviceId = ''
  private monitorDeviceId = ''
  private defaultOutputDeviceId = ''
  private monitoringEnabled = false
  private monitorVolume = 100
  private recordDestination: MediaStreamAudioDestinationNode | null = null
  private recorder: MediaRecorder | null = null
  private recordingParts: BlobPart[] = []
  private tickId: number | null = null
  private controls: ProcessingSettings = { ...DEFAULT_SETTINGS }
  private captureControls: CaptureSettings = { ...DEFAULT_CAPTURE_SETTINGS }
  private voiceControls: VoiceSettings = { ...DEFAULT_VOICE_SETTINGS }
  private gateOpen = true
  private gateHoldUntil = 0
  private meterListeners = new Set<(snapshot: AudioMeterSnapshot) => void>()
  private waveformBuffer = new Float32Array(1000)
  private waveformCursor = 0
  private latestSnapshot: AudioMeterSnapshot = EMPTY_METER

  get isConnected() {
    return this.stream !== null && this.context !== null
  }

  get isRecording() {
    return this.recorder?.state === 'recording'
  }

  get snapshot() {
    return this.latestSnapshot
  }

  subscribe(listener: (snapshot: AudioMeterSnapshot) => void) {
    this.meterListeners.add(listener)
    listener(this.latestSnapshot)
    return () => this.meterListeners.delete(listener)
  }

  async listInputDevices(): Promise<AudioInputDevice[]> {
    if (!navigator.mediaDevices?.enumerateDevices) return []
    const devices = await navigator.mediaDevices.enumerateDevices()
    return devices
      .filter((device) => device.kind === 'audioinput')
      .map((device, index) => ({
        deviceId: device.deviceId,
        label: device.label || `Микрофон ${index + 1}`,
      }))
  }

  async listOutputDevices(): Promise<AudioOutputDevice[]> {
    if (!navigator.mediaDevices?.enumerateDevices) return []
    const devices = await navigator.mediaDevices.enumerateDevices()
    const defaultGroupId = devices.find((device) => device.kind === 'audiooutput' && device.deviceId === 'default')?.groupId
    this.defaultOutputDeviceId = defaultGroupId
      ? devices.find((device) => device.kind === 'audiooutput' && device.deviceId && device.deviceId !== 'default' && device.groupId === defaultGroupId)?.deviceId ?? ''
      : ''
    this.syncMonitorPlayback()
    return devices
      .filter((device) => device.kind === 'audiooutput' && device.deviceId && device.deviceId !== 'default')
      .map((device, index) => ({
        deviceId: device.deviceId,
        label: device.label || `Выходное устройство ${index + 1}`,
      }))
  }

  async setOutputDevice(deviceId: string) {
    if (!this.context) throw new Error('Сначала подключите микрофон')
    const contextWithSink = this.context as AudioContext & { setSinkId?: (sinkId: string) => Promise<void> }
    if (!contextWithSink.setSinkId) {
      throw new Error('Выбор выходного устройства не поддерживается этой версией приложения')
    }
    await contextWithSink.setSinkId(deviceId)
    this.outputDeviceId = deviceId
    this.syncMonitorPlayback()
  }

  async setMonitorDevice(deviceId: string) {
    const monitorAudio = this.monitorAudioElement
    if (monitorAudio) {
      const audioWithSink = monitorAudio as HTMLAudioElement & { setSinkId?: (sinkId: string) => Promise<void> }
      if (audioWithSink.setSinkId) {
        await audioWithSink.setSinkId(deviceId)
      } else if (deviceId) {
        throw new Error('Выбор отдельного устройства прослушивания не поддерживается этой версией приложения')
      }
    }
    this.monitorDeviceId = deviceId
    this.syncMonitorPlayback()
  }

  private shouldPlayMonitorSeparately() {
    const outputDeviceId = this.outputDeviceId || this.defaultOutputDeviceId
    const monitorDeviceId = this.monitorDeviceId || this.defaultOutputDeviceId
    return this.monitoringEnabled && hasSeparateMonitorOutput(outputDeviceId, monitorDeviceId)
  }

  setMonitorVolume(value: number) {
    this.monitorVolume = normalizeMonitorVolume(value)
    this.syncMonitorPlayback()
  }

  private syncMonitorPlayback() {
    if (!this.context || !this.outputRouteGain || !this.monitorGain || !this.monitorAudioElement) return
    const now = this.context.currentTime
    const shouldPlay = this.shouldPlayMonitorSeparately()
    const gains = getMonitoringGains(this.monitoringEnabled, shouldPlay, this.monitorVolume)
    this.outputRouteGain.gain.setTargetAtTime(gains.outputRouteGain, now, 0.025)
    this.monitorGain.gain.setTargetAtTime(gains.monitorGain, now, 0.025)
    if (!shouldPlay) {
      this.monitorAudioElement.pause()
      return
    }
    if (this.monitorAudioElement.paused) void this.monitorAudioElement.play().catch(() => undefined)
  }

  async connect(
    deviceId: string | undefined,
    settings: ProcessingSettings,
    captureSettings: CaptureSettings = this.captureControls,
    voiceSettings: VoiceSettings = this.voiceControls,
  ) {
    if (!navigator.mediaDevices?.getUserMedia) {
      throw new Error('Доступ к микрофону недоступен в этом окружении')
    }

    await this.disconnect()
    const audio: MediaTrackConstraints = {
      echoCancellation: captureSettings.echoCancellation,
      noiseSuppression: captureSettings.noiseSuppression,
      autoGainControl: captureSettings.autoGainControl,
      ...(deviceId ? { deviceId: { exact: deviceId } } : {}),
    }
    const stream = await navigator.mediaDevices.getUserMedia({ audio, video: false })
    const context = new AudioContext({ latencyHint: 'interactive' })
    await context.resume()

    let pitchShifter: AudioWorkletNode | null = null
    if (context.audioWorklet && typeof AudioWorkletNode !== 'undefined') {
      try {
        const workletUrl = new URL(`${import.meta.env.BASE_URL}audio/pitch-shifter-processor.js`, window.location.href)
        await context.audioWorklet.addModule(workletUrl.href)
        pitchShifter = new AudioWorkletNode(context, 'mictune-pitch-shifter', {
          numberOfInputs: 1,
          numberOfOutputs: 1,
          outputChannelCount: [2],
          channelCount: 2,
          channelCountMode: 'max',
        })
      } catch {
        // Other voice effects still work if the runtime cannot load AudioWorklet modules.
        pitchShifter = null
      }
    }

    const [tankSceneBuffer, trenchSceneBuffer, trenchAudioAssets] = await Promise.all([
      makeSceneBuffer(context, 'tank'),
      makeSceneBuffer(context, 'trench'),
      loadTrenchAudioAssets(context),
    ])

    const source = context.createMediaStreamSource(stream)
    const inputGain = context.createGain()
    const inputAnalyser = context.createAnalyser()
    const gate = context.createGain()
    const lowCut = context.createBiquadFilter()
    const lowEq = context.createBiquadFilter()
    const bodyEq = context.createBiquadFilter()
    const presenceEq = context.createBiquadFilter()
    const airEq = context.createBiquadFilter()
    const compressor = context.createDynamicsCompressor()
    const voiceDryGain = context.createGain()
    const robotModulator = context.createGain()
    const robotOscillator = context.createOscillator()
    const robotShaper = context.createWaveShaper()
    const robotWetGain = context.createGain()
    const radioHighPass = context.createBiquadFilter()
    const radioLowPass = context.createBiquadFilter()
    const radioShaper = context.createWaveShaper()
    const radioWetGain = context.createGain()
    const tankHighPass = context.createBiquadFilter()
    const tankLowPass = context.createBiquadFilter()
    const tankBody = context.createBiquadFilter()
    const tankIntercomResonance = context.createBiquadFilter()
    const tankVibrationGain = context.createGain()
    const tankVibrationOscillator = context.createOscillator()
    const tankVibrationDepth = context.createGain()
    const tankShaper = context.createWaveShaper()
    const tankWetGain = context.createGain()
    const tankReflectionDelay = context.createDelay(0.08)
    const tankReflectionGain = context.createGain()
    const barrelHighPass = context.createBiquadFilter()
    const barrelLowPass = context.createBiquadFilter()
    const barrelBody = context.createBiquadFilter()
    const barrelResonance = context.createBiquadFilter()
    const barrelUpperResonance = context.createBiquadFilter()
    const barrelReflectionDelay = context.createDelay(0.03)
    const barrelReflectionGain = context.createGain()
    const barrelReflectionDelay2 = context.createDelay(0.04)
    const barrelReflectionGain2 = context.createGain()
    const barrelWetGain = context.createGain()
    const tankSceneSource = context.createBufferSource()
    tankSceneSource.buffer = tankSceneBuffer
    tankSceneSource.loop = true
    const tankSceneGain = context.createGain()
    const trenchSceneSource = context.createBufferSource()
    trenchSceneSource.buffer = trenchSceneBuffer
    trenchSceneSource.loop = true
    const trenchSceneFilter = context.createBiquadFilter()
    trenchSceneFilter.type = 'lowpass'
    trenchSceneFilter.frequency.value = 6_500
    const trenchSceneGain = context.createGain()
    const trenchEventGain = context.createGain()
    const pitchFallback = context.createBiquadFilter()
    const pitchWetGain = context.createGain()
    const animeHighPass = context.createBiquadFilter()
    const animeBody = context.createBiquadFilter()
    const animeFormant = context.createBiquadFilter()
    const animePresence = context.createBiquadFilter()
    const animeAir = context.createBiquadFilter()
    const animeWetGain = context.createGain()
    const cryingTremolo = context.createGain()
    const cryingOscillator = context.createOscillator()
    const cryingDepth = context.createGain()
    const cryingHighPass = context.createBiquadFilter()
    const cryingBody = context.createBiquadFilter()
    const cryingNasal = context.createBiquadFilter()
    const cryingFormant = context.createBiquadFilter()
    const cryingAir = context.createBiquadFilter()
    const cryingWetGain = context.createGain()
    const telephoneHighPass = context.createBiquadFilter()
    const telephoneLowPass = context.createBiquadFilter()
    const telephoneShaper = context.createWaveShaper()
    const telephoneWetGain = context.createGain()
    const megaphoneHighPass = context.createBiquadFilter()
    const megaphoneLowPass = context.createBiquadFilter()
    const megaphonePresence = context.createBiquadFilter()
    const megaphoneShaper = context.createWaveShaper()
    const megaphoneWetGain = context.createGain()
    const echoDelay = context.createDelay(0.8)
    const echoFeedbackGain = context.createGain()
    const echoLowPass = context.createBiquadFilter()
    const echoWetGain = context.createGain()
    const alienModulator = context.createGain()
    const alienOscillator = context.createOscillator()
    const alienShaper = context.createWaveShaper()
    const alienWetGain = context.createGain()
    const processedPathGain = context.createGain()
    const bypassPathGain = context.createGain()
    const outputGain = context.createGain()
    const masterLimiter = context.createDynamicsCompressor()
    const outputRouteGain = context.createGain()
    const outputAnalyser = context.createAnalyser()
    const monitorGain = context.createGain()
    const monitorDestination = context.createMediaStreamDestination()
    const monitorAudioElement = document.createElement('audio')
    monitorAudioElement.preload = 'none'
    monitorAudioElement.volume = 1
    monitorAudioElement.srcObject = monitorDestination.stream
    const recordDestination = context.createMediaStreamDestination()

    monitorGain.gain.value = 0
    outputRouteGain.gain.value = 0
    voiceDryGain.gain.value = 1
    robotModulator.gain.value = 0
    alienModulator.gain.value = 0
    robotWetGain.gain.value = 0
    radioWetGain.gain.value = 0
    processedPathGain.gain.value = this.bypassEnabled ? 0 : 1
    bypassPathGain.gain.value = this.bypassEnabled ? 1 : 0
    inputAnalyser.fftSize = 2048
    inputAnalyser.smoothingTimeConstant = 0.18
    outputAnalyser.fftSize = 1024
    outputAnalyser.smoothingTimeConstant = 0.45
    masterLimiter.threshold.value = -2
    masterLimiter.knee.value = 1.5
    masterLimiter.ratio.value = 18
    masterLimiter.attack.value = 0.003
    masterLimiter.release.value = 0.12

    lowCut.type = 'highpass'
    lowEq.type = 'lowshelf'
    lowEq.frequency.value = 160
    bodyEq.type = 'peaking'
    bodyEq.frequency.value = 360
    bodyEq.Q.value = 0.8
    presenceEq.type = 'peaking'
    presenceEq.frequency.value = 3200
    presenceEq.Q.value = 0.9
    airEq.type = 'highshelf'
    airEq.frequency.value = 8500
    robotOscillator.type = 'sine'
    robotOscillator.frequency.value = voiceSettings.robotFrequencyHz
    robotShaper.curve = makeSaturationCurve(voiceSettings.robotDrive)
    robotShaper.oversample = '2x'
    radioHighPass.type = 'highpass'
    radioHighPass.frequency.value = 320
    radioLowPass.type = 'lowpass'
    radioLowPass.frequency.value = voiceSettings.radioToneHz
    radioShaper.curve = makeSaturationCurve(36)
    radioShaper.oversample = '2x'
    tankHighPass.type = 'highpass'
    tankHighPass.frequency.value = 185
    tankHighPass.Q.value = 0.72
    tankLowPass.type = 'lowpass'
    tankLowPass.frequency.value = 2_850
    tankLowPass.Q.value = 0.78
    tankBody.type = 'peaking'
    tankBody.frequency.value = 360
    tankBody.Q.value = 0.9
    tankBody.gain.value = 2.5
    tankIntercomResonance.type = 'peaking'
    tankIntercomResonance.frequency.value = 1_080
    tankIntercomResonance.Q.value = 1.25
    tankIntercomResonance.gain.value = 2.2
    tankVibrationGain.gain.value = 0.985
    tankVibrationOscillator.type = 'sine'
    tankVibrationOscillator.frequency.value = 38
    tankVibrationDepth.gain.value = 0.014
    tankShaper.curve = makeSaturationCurve(34)
    tankShaper.oversample = '2x'
    tankWetGain.gain.value = 0
    tankReflectionDelay.delayTime.value = 0.023
    tankReflectionGain.gain.value = 0
    barrelHighPass.type = 'highpass'
    barrelHighPass.frequency.value = 135
    barrelHighPass.Q.value = 0.72
    barrelLowPass.type = 'lowpass'
    barrelLowPass.frequency.value = 2_400
    barrelLowPass.Q.value = 0.82
    barrelBody.type = 'peaking'
    barrelBody.frequency.value = 300
    barrelBody.Q.value = 0.95
    barrelBody.gain.value = 2.5
    barrelResonance.type = 'peaking'
    barrelResonance.frequency.value = 690
    barrelResonance.Q.value = 2
    barrelResonance.gain.value = 5
    barrelUpperResonance.type = 'peaking'
    barrelUpperResonance.frequency.value = 1_380
    barrelUpperResonance.Q.value = 1.55
    barrelUpperResonance.gain.value = 2.8
    barrelReflectionDelay.delayTime.value = 0.011
    barrelReflectionGain.gain.value = 0
    barrelReflectionDelay2.delayTime.value = 0.018
    barrelReflectionGain2.gain.value = 0
    barrelWetGain.gain.value = 0
    tankSceneGain.gain.value = 0
    trenchSceneGain.gain.value = 0
    trenchEventGain.gain.value = 0
    pitchFallback.type = 'lowshelf'
    pitchFallback.frequency.value = 180
    pitchFallback.gain.value = 4
    animeHighPass.type = 'highpass'
    animeHighPass.frequency.value = 155
    animeHighPass.Q.value = 0.72
    animeBody.type = 'peaking'
    animeBody.frequency.value = 390
    animeBody.Q.value = 0.78
    animeBody.gain.value = -3.8
    animeFormant.type = 'peaking'
    animeFormant.frequency.value = 2_150
    animeFormant.Q.value = 0.92
    animeFormant.gain.value = 5.4
    animePresence.type = 'peaking'
    animePresence.frequency.value = 3_450
    animePresence.Q.value = 0.88
    animePresence.gain.value = 5.2
    animeAir.type = 'highshelf'
    animeAir.frequency.value = 6_300
    animeAir.gain.value = 3.8
    animeWetGain.gain.value = 0
    cryingTremolo.gain.value = 1
    cryingOscillator.type = 'sine'
    cryingOscillator.frequency.value = 5.5
    cryingDepth.gain.value = 0
    cryingHighPass.type = 'highpass'
    cryingHighPass.frequency.value = 175
    cryingHighPass.Q.value = 0.72
    cryingBody.type = 'peaking'
    cryingBody.frequency.value = 480
    cryingBody.Q.value = 0.85
    cryingBody.gain.value = -1.8
    cryingNasal.type = 'peaking'
    cryingNasal.frequency.value = 1_450
    cryingNasal.Q.value = 1.1
    cryingNasal.gain.value = 2.8
    cryingFormant.type = 'peaking'
    cryingFormant.frequency.value = 2_850
    cryingFormant.Q.value = 0.9
    cryingFormant.gain.value = 1.8
    cryingAir.type = 'highshelf'
    cryingAir.frequency.value = 5_400
    cryingAir.gain.value = 1.8
    cryingWetGain.gain.value = 0
    telephoneHighPass.type = 'highpass'
    telephoneHighPass.frequency.value = 320
    telephoneLowPass.type = 'lowpass'
    telephoneLowPass.frequency.value = voiceSettings.toneHz
    telephoneShaper.curve = makeSaturationCurve(16)
    telephoneShaper.oversample = '2x'
    megaphoneHighPass.type = 'highpass'
    megaphoneHighPass.frequency.value = 520
    megaphoneLowPass.type = 'lowpass'
    megaphoneLowPass.frequency.value = 5600
    megaphonePresence.type = 'peaking'
    megaphonePresence.frequency.value = 1450
    megaphonePresence.Q.value = 0.8
    megaphonePresence.gain.value = 8
    megaphoneShaper.curve = makeSaturationCurve(56)
    megaphoneShaper.oversample = '2x'
    echoDelay.delayTime.value = voiceSettings.echoDelayMs / 1000
    echoFeedbackGain.gain.value = 0
    echoLowPass.type = 'lowpass'
    echoLowPass.frequency.value = 4200
    pitchWetGain.gain.value = 0
    telephoneWetGain.gain.value = 0
    megaphoneWetGain.gain.value = 0
    echoWetGain.gain.value = 0
    alienWetGain.gain.value = 0
    alienOscillator.type = 'sine'
    alienOscillator.frequency.value = 38
    alienShaper.curve = makeSaturationCurve(52)
    alienShaper.oversample = '2x'

    source.connect(inputGain)
    inputGain.connect(inputAnalyser)
    inputGain.connect(gate)
    gate.connect(lowCut)
    lowCut.connect(lowEq)
    lowEq.connect(bodyEq)
    bodyEq.connect(presenceEq)
    presenceEq.connect(airEq)
    airEq.connect(compressor)
    compressor.connect(voiceDryGain)
    voiceDryGain.connect(processedPathGain)
    compressor.connect(robotModulator)
    robotOscillator.connect(robotModulator.gain)
    robotModulator.connect(robotShaper)
    robotShaper.connect(robotWetGain)
    robotWetGain.connect(processedPathGain)
    compressor.connect(radioHighPass)
    radioHighPass.connect(radioLowPass)
    radioLowPass.connect(radioShaper)
    radioShaper.connect(radioWetGain)
    radioWetGain.connect(processedPathGain)
    compressor.connect(tankHighPass)
    tankHighPass.connect(tankLowPass)
    tankLowPass.connect(tankBody)
    tankBody.connect(tankIntercomResonance)
    tankIntercomResonance.connect(tankVibrationGain)
    tankVibrationOscillator.connect(tankVibrationDepth)
    tankVibrationDepth.connect(tankVibrationGain.gain)
    tankVibrationGain.connect(tankShaper)
    tankShaper.connect(tankWetGain)
    tankWetGain.connect(processedPathGain)
    tankShaper.connect(tankReflectionDelay)
    tankReflectionDelay.connect(tankReflectionGain)
    tankReflectionGain.connect(processedPathGain)
    compressor.connect(barrelHighPass)
    barrelHighPass.connect(barrelLowPass)
    barrelLowPass.connect(barrelBody)
    barrelBody.connect(barrelResonance)
    barrelResonance.connect(barrelUpperResonance)
    barrelUpperResonance.connect(barrelWetGain)
    barrelWetGain.connect(processedPathGain)
    barrelUpperResonance.connect(barrelReflectionDelay)
    barrelReflectionDelay.connect(barrelReflectionGain)
    barrelReflectionGain.connect(processedPathGain)
    barrelUpperResonance.connect(barrelReflectionDelay2)
    barrelReflectionDelay2.connect(barrelReflectionGain2)
    barrelReflectionGain2.connect(processedPathGain)
    const pitchSource: AudioNode = pitchShifter ?? pitchFallback
    compressor.connect(pitchSource)
    pitchSource.connect(pitchWetGain)
    pitchSource.connect(alienModulator)
    alienOscillator.connect(alienModulator.gain)
    alienModulator.connect(alienShaper)
    alienShaper.connect(alienWetGain)
    pitchWetGain.connect(processedPathGain)
    pitchSource.connect(animeHighPass)
    animeHighPass.connect(animeBody)
    animeBody.connect(animeFormant)
    animeFormant.connect(animePresence)
    animePresence.connect(animeAir)
    animeAir.connect(animeWetGain)
    animeWetGain.connect(processedPathGain)
    pitchSource.connect(cryingTremolo)
    cryingOscillator.connect(cryingDepth)
    cryingDepth.connect(cryingTremolo.gain)
    cryingTremolo.connect(cryingHighPass)
    cryingHighPass.connect(cryingBody)
    cryingBody.connect(cryingNasal)
    cryingNasal.connect(cryingFormant)
    cryingFormant.connect(cryingAir)
    cryingAir.connect(cryingWetGain)
    cryingWetGain.connect(processedPathGain)
    alienWetGain.connect(processedPathGain)
    compressor.connect(telephoneHighPass)
    telephoneHighPass.connect(telephoneLowPass)
    telephoneLowPass.connect(telephoneShaper)
    telephoneShaper.connect(telephoneWetGain)
    telephoneWetGain.connect(processedPathGain)
    compressor.connect(megaphoneHighPass)
    megaphoneHighPass.connect(megaphoneLowPass)
    megaphoneLowPass.connect(megaphonePresence)
    megaphonePresence.connect(megaphoneShaper)
    megaphoneShaper.connect(megaphoneWetGain)
    megaphoneWetGain.connect(processedPathGain)
    compressor.connect(echoDelay)
    echoDelay.connect(echoFeedbackGain)
    echoFeedbackGain.connect(echoDelay)
    echoDelay.connect(echoLowPass)
    echoLowPass.connect(echoWetGain)
    echoWetGain.connect(processedPathGain)
    // Keep ambience upstream of outputGain so voice and scene effects share one mix.
    tankSceneSource.connect(tankSceneGain)
    tankSceneGain.connect(processedPathGain)
    trenchSceneSource.connect(trenchSceneFilter)
    trenchSceneFilter.connect(trenchSceneGain)
    trenchSceneGain.connect(processedPathGain)
    trenchEventGain.connect(processedPathGain)
    inputGain.connect(bypassPathGain)
    processedPathGain.connect(outputGain)
    bypassPathGain.connect(outputGain)
    outputGain.connect(masterLimiter)
    masterLimiter.connect(outputAnalyser)
    // Keep the target-app route opt-in; mirror the same limited mix through a
    // separate media element so headphone selection does not redirect output.
    masterLimiter.connect(outputRouteGain)
    outputRouteGain.connect(context.destination)
    masterLimiter.connect(monitorGain)
    monitorGain.connect(monitorDestination)
    masterLimiter.connect(recordDestination)
    robotOscillator.start()
    alienOscillator.start()
    cryingOscillator.start()
    tankVibrationOscillator.start()
    tankSceneSource.start()
    trenchSceneSource.start()

    this.context = context
    this.stream = stream
    this.source = source
    this.inputGain = inputGain
    this.inputAnalyser = inputAnalyser
    this.outputAnalyser = outputAnalyser
    this.gate = gate
    this.lowCut = lowCut
    this.lowEq = lowEq
    this.bodyEq = bodyEq
    this.presenceEq = presenceEq
    this.airEq = airEq
    this.compressor = compressor
    this.voiceDryGain = voiceDryGain
    this.robotModulator = robotModulator
    this.robotOscillator = robotOscillator
    this.robotShaper = robotShaper
    this.robotWetGain = robotWetGain
    this.radioHighPass = radioHighPass
    this.radioLowPass = radioLowPass
    this.radioShaper = radioShaper
    this.radioWetGain = radioWetGain
    this.tankHighPass = tankHighPass
    this.tankLowPass = tankLowPass
    this.tankBody = tankBody
    this.tankIntercomResonance = tankIntercomResonance
    this.tankVibrationGain = tankVibrationGain
    this.tankVibrationOscillator = tankVibrationOscillator
    this.tankVibrationDepth = tankVibrationDepth
    this.tankShaper = tankShaper
    this.tankWetGain = tankWetGain
    this.tankReflectionDelay = tankReflectionDelay
    this.tankReflectionGain = tankReflectionGain
    this.barrelHighPass = barrelHighPass
    this.barrelLowPass = barrelLowPass
    this.barrelBody = barrelBody
    this.barrelResonance = barrelResonance
    this.barrelUpperResonance = barrelUpperResonance
    this.barrelReflectionDelay = barrelReflectionDelay
    this.barrelReflectionGain = barrelReflectionGain
    this.barrelReflectionDelay2 = barrelReflectionDelay2
    this.barrelReflectionGain2 = barrelReflectionGain2
    this.barrelWetGain = barrelWetGain
    this.tankSceneSource = tankSceneSource
    this.tankSceneGain = tankSceneGain
    this.trenchSceneSource = trenchSceneSource
    this.trenchSceneFilter = trenchSceneFilter
    this.trenchSceneGain = trenchSceneGain
    this.trenchEventGain = trenchEventGain
    this.trenchAudioAssets = trenchAudioAssets
    this.pitchShifter = pitchShifter
    this.pitchFallback = pitchFallback
    this.pitchWetGain = pitchWetGain
    this.animeHighPass = animeHighPass
    this.animeBody = animeBody
    this.animeFormant = animeFormant
    this.animePresence = animePresence
    this.animeAir = animeAir
    this.animeWetGain = animeWetGain
    this.cryingTremolo = cryingTremolo
    this.cryingOscillator = cryingOscillator
    this.cryingDepth = cryingDepth
    this.cryingHighPass = cryingHighPass
    this.cryingBody = cryingBody
    this.cryingNasal = cryingNasal
    this.cryingFormant = cryingFormant
    this.cryingAir = cryingAir
    this.cryingWetGain = cryingWetGain
    this.telephoneHighPass = telephoneHighPass
    this.telephoneLowPass = telephoneLowPass
    this.telephoneShaper = telephoneShaper
    this.telephoneWetGain = telephoneWetGain
    this.megaphoneHighPass = megaphoneHighPass
    this.megaphoneLowPass = megaphoneLowPass
    this.megaphonePresence = megaphonePresence
    this.megaphoneShaper = megaphoneShaper
    this.megaphoneWetGain = megaphoneWetGain
    this.echoDelay = echoDelay
    this.echoFeedbackGain = echoFeedbackGain
    this.echoLowPass = echoLowPass
    this.echoWetGain = echoWetGain
    this.alienModulator = alienModulator
    this.alienOscillator = alienOscillator
    this.alienShaper = alienShaper
    this.alienWetGain = alienWetGain
    this.processedPathGain = processedPathGain
    this.bypassPathGain = bypassPathGain
    this.outputGain = outputGain
    this.masterLimiter = masterLimiter
    this.outputRouteGain = outputRouteGain
    this.monitorGain = monitorGain
    this.monitorDestination = monitorDestination
    this.monitorAudioElement = monitorAudioElement
    this.outputDeviceId = ''
    this.monitorDeviceId = ''
    this.monitoringEnabled = false
    this.recordDestination = recordDestination
    this.controls = { ...settings }
    this.captureControls = { ...captureSettings }
    this.voiceControls = { ...voiceSettings }
    this.gateOpen = true
    this.waveformBuffer.fill(0)
    this.waveformCursor = 0
    this.applySettings(settings)
    this.applyVoiceSettings(voiceSettings)
    this.startMeterLoop()
    this.scheduleTrenchCycle(context, context.currentTime + 0.2)

    return {
      deviceId: stream.getAudioTracks()[0]?.getSettings().deviceId ?? deviceId ?? '',
      label: stream.getAudioTracks()[0]?.label ?? 'Микрофон',
    }
  }

  updateSettings(settings: ProcessingSettings) {
    this.controls = { ...settings }
    this.applySettings(settings)
  }

  async updateCaptureSettings(settings: CaptureSettings) {
    const track = this.stream?.getAudioTracks()[0]
    if (track) {
      await track.applyConstraints({
        echoCancellation: settings.echoCancellation,
        noiseSuppression: settings.noiseSuppression,
        autoGainControl: settings.autoGainControl,
      })
    }
    this.captureControls = { ...settings }
  }

  setVoiceSettings(settings: VoiceSettings) {
    this.voiceControls = { ...settings }
    this.applyVoiceSettings(settings)
  }

  setBypass(enabled: boolean) {
    this.bypassEnabled = enabled
    if (!this.context || !this.processedPathGain || !this.bypassPathGain) return

    const now = this.context.currentTime
    this.processedPathGain.gain.cancelScheduledValues(now)
    this.bypassPathGain.gain.cancelScheduledValues(now)
    this.processedPathGain.gain.setTargetAtTime(enabled ? 0 : 1, now, 0.018)
    this.bypassPathGain.gain.setTargetAtTime(enabled ? 1 : 0, now, 0.018)
  }

  // The monitoring control is the explicit master switch for both output paths.
  async setMonitoring(enabled: boolean) {
    this.monitoringEnabled = enabled
    if (!this.outputRouteGain || !this.monitorGain || !this.context || !this.monitorAudioElement) return

    const now = this.context.currentTime
    const shouldPlay = this.shouldPlayMonitorSeparately()
    const gains = getMonitoringGains(enabled, shouldPlay, this.monitorVolume)
    this.outputRouteGain.gain.setTargetAtTime(gains.outputRouteGain, now, 0.025)
    this.monitorGain.gain.setTargetAtTime(gains.monitorGain, now, 0.025)
    if (!shouldPlay) {
      this.monitorAudioElement.pause()
      return
    }

    try {
      await this.monitorAudioElement.play()
    } catch {
      this.monitoringEnabled = false
      const now = this.context.currentTime
      this.outputRouteGain.gain.setTargetAtTime(0, now, 0.025)
      this.monitorGain.gain.setTargetAtTime(0, now, 0.025)
      this.monitorAudioElement.pause()
      throw new Error('Не удалось включить прослушивание. Проверьте выбранный выход и разрешение на воспроизведение звука.')
    }
  }

  startRecording() {
    if (!this.recordDestination) throw new Error('Сначала подключите микрофон')
    if (typeof MediaRecorder === 'undefined') throw new Error('Запись звука недоступна в этой версии')
    if (this.isRecording) return

    const preferredType = 'audio/webm;codecs=opus'
    const options = MediaRecorder.isTypeSupported(preferredType) ? { mimeType: preferredType } : undefined
    const recorder = new MediaRecorder(this.recordDestination.stream, options)
    this.recordingParts = []
    recorder.ondataavailable = (event) => {
      if (event.data.size > 0) this.recordingParts.push(event.data)
    }
    recorder.start(200)
    this.recorder = recorder
  }

  stopRecording(): Promise<Blob> {
    const recorder = this.recorder
    if (!recorder || recorder.state === 'inactive') {
      return Promise.reject(new Error('Сейчас ничего не записывается'))
    }

    return new Promise((resolve, reject) => {
      recorder.onerror = () => reject(new Error('Не удалось завершить запись'))
      recorder.onstop = () => {
        const blob = new Blob(this.recordingParts, { type: recorder.mimeType || 'audio/webm' })
        this.recordingParts = []
        this.recorder = null
        resolve(blob)
      }
      recorder.stop()
    })
  }

  async disconnect() {
    if (this.tickId !== null) {
      window.clearInterval(this.tickId)
      this.tickId = null
    }
    this.stopTrenchEvents()

    if (this.recorder?.state === 'recording') {
      this.recorder.ondataavailable = null
      this.recorder.onstop = null
      this.recorder.stop()
    }
    this.recorder = null
    this.recordingParts = []

    if (this.context) {
      const now = this.context.currentTime
      this.outputRouteGain?.gain.setValueAtTime(0, now)
      this.monitorGain?.gain.setValueAtTime(0, now)
    }
    this.monitorAudioElement?.pause()
    if (this.monitorAudioElement) this.monitorAudioElement.srcObject = null
    this.monitorAudioElement = null
    this.monitorDestination?.stream.getTracks().forEach((track) => track.stop())
    this.monitorDestination = null
    this.outputDeviceId = ''
    this.monitorDeviceId = ''
    this.monitoringEnabled = false

    this.stream?.getTracks().forEach((track) => track.stop())
    this.stream = null
    this.source?.disconnect()
    this.source = null
    if (this.robotOscillator) {
      try { this.robotOscillator.stop() } catch { /* Oscillator may already be stopped. */ }
      this.robotOscillator = null
    }
    if (this.alienOscillator) {
      try { this.alienOscillator.stop() } catch { /* Oscillator may already be stopped. */ }
      this.alienOscillator = null
    }
    if (this.cryingOscillator) {
      try { this.cryingOscillator.stop() } catch { /* Oscillator may already be stopped. */ }
      this.cryingOscillator = null
    }
    if (this.tankVibrationOscillator) {
      try { this.tankVibrationOscillator.stop() } catch { /* Oscillator may already be stopped. */ }
      this.tankVibrationOscillator = null
    }
    if (this.tankSceneSource) {
      try { this.tankSceneSource.stop() } catch { /* Buffer source may already be stopped. */ }
      this.tankSceneSource = null
    }
    if (this.trenchSceneSource) {
      try { this.trenchSceneSource.stop() } catch { /* Buffer source may already be stopped. */ }
      this.trenchSceneSource = null
    }
    const audioContext = this.context
    this.context = null
    if (audioContext) await audioContext.close().catch(() => undefined)
    this.inputGain = null
    this.inputAnalyser = null
    this.outputAnalyser = null
    this.gate = null
    this.lowCut = null
    this.lowEq = null
    this.bodyEq = null
    this.presenceEq = null
    this.airEq = null
    this.compressor = null
    this.voiceDryGain = null
    this.robotModulator = null
    this.robotShaper = null
    this.robotWetGain = null
    this.radioHighPass = null
    this.radioLowPass = null
    this.radioShaper = null
    this.radioWetGain = null
    this.tankHighPass = null
    this.tankLowPass = null
    this.tankBody = null
    this.tankIntercomResonance = null
    this.tankVibrationGain = null
    this.tankVibrationDepth = null
    this.tankShaper = null
    this.tankWetGain = null
    this.tankReflectionDelay = null
    this.tankReflectionGain = null
    this.barrelHighPass = null
    this.barrelLowPass = null
    this.barrelBody = null
    this.barrelResonance = null
    this.barrelUpperResonance = null
    this.barrelReflectionDelay = null
    this.barrelReflectionGain = null
    this.barrelReflectionDelay2 = null
    this.barrelReflectionGain2 = null
    this.barrelWetGain = null
    this.tankSceneGain = null
    this.trenchSceneFilter = null
    this.trenchSceneGain = null
    this.trenchEventGain = null
    this.trenchAudioAssets = null
    this.pitchShifter = null
    this.pitchFallback = null
    this.pitchWetGain = null
    this.animeHighPass = null
    this.animeBody = null
    this.animeFormant = null
    this.animePresence = null
    this.animeAir = null
    this.animeWetGain = null
    this.cryingTremolo = null
    this.cryingDepth = null
    this.cryingHighPass = null
    this.cryingBody = null
    this.cryingNasal = null
    this.cryingFormant = null
    this.cryingAir = null
    this.cryingWetGain = null
    this.telephoneHighPass = null
    this.telephoneLowPass = null
    this.telephoneShaper = null
    this.telephoneWetGain = null
    this.megaphoneHighPass = null
    this.megaphoneLowPass = null
    this.megaphonePresence = null
    this.megaphoneShaper = null
    this.megaphoneWetGain = null
    this.echoDelay = null
    this.echoFeedbackGain = null
    this.echoLowPass = null
    this.echoWetGain = null
    this.alienModulator = null
    this.alienShaper = null
    this.alienWetGain = null
    this.processedPathGain = null
    this.bypassPathGain = null
    this.outputGain = null
    this.masterLimiter = null
    this.outputRouteGain = null
    this.monitorGain = null
    this.recordDestination = null
    this.latestSnapshot = EMPTY_METER
    this.meterListeners.forEach((listener) => listener(EMPTY_METER))
  }

  private applySettings(settings: ProcessingSettings) {
    if (!this.context) return
    const now = this.context.currentTime

    if (this.inputGain) this.inputGain.gain.setTargetAtTime(dbToGain(settings.gainDb), now, 0.02)
    if (this.lowCut) {
      this.lowCut.type = settings.lowCutEnabled ? 'highpass' : 'allpass'
      this.lowCut.frequency.setTargetAtTime(settings.lowCutHz, now, 0.025)
    }
    if (this.lowEq) this.lowEq.gain.setTargetAtTime(settings.eqEnabled ? settings.eqLow : 0, now, 0.025)
    if (this.bodyEq) this.bodyEq.gain.setTargetAtTime(settings.eqEnabled ? settings.eqBody : 0, now, 0.025)
    if (this.presenceEq) this.presenceEq.gain.setTargetAtTime(settings.eqEnabled ? settings.eqPresence : 0, now, 0.025)
    if (this.airEq) this.airEq.gain.setTargetAtTime(settings.eqEnabled ? settings.eqAir : 0, now, 0.025)
    if (this.compressor) {
      this.compressor.threshold.setTargetAtTime(settings.compressorEnabled ? settings.compressorThresholdDb : 0, now, 0.025)
      this.compressor.ratio.setTargetAtTime(settings.compressorEnabled ? settings.compressorRatio : 1, now, 0.025)
      this.compressor.knee.setTargetAtTime(settings.compressorEnabled ? settings.compressorKneeDb : 0, now, 0.025)
      this.compressor.attack.setTargetAtTime(Math.max(0.001, Math.min(0.5, settings.compressorAttackMs / 1000)), now, 0.025)
      this.compressor.release.setTargetAtTime(Math.max(0.005, Math.min(1, settings.compressorReleaseMs / 1000)), now, 0.025)
    }
    if (!settings.gateEnabled && this.gate) {
      this.gateOpen = true
      this.gate.gain.setTargetAtTime(1, now, 0.02)
    }
  }

  private applyVoiceSettings(settings: VoiceSettings) {
    if (!this.context) return
    const now = this.context.currentTime
    const mix = settings.mode === 'natural' ? 0 : Math.max(0, Math.min(1, settings.mix / 100))
    const robotMix = settings.mode === 'robot' ? mix : 0
    const radioMix = settings.mode === 'radio' || settings.mode === 'trench' ? mix : 0
    const tankMix = settings.mode === 'tank' ? mix : 0
    const barrelMix = settings.mode === 'barrel' ? mix : 0
    const pitchMix = settings.mode === 'deep' || settings.mode === 'chipmunk' ? mix : 0
    const animeMix = settings.mode === 'anime' ? mix : 0
    const cryingMix = settings.mode === 'crying' ? mix : 0
    const cryingIntensity = Math.max(0, Math.min(1, settings.cryingIntensity / 100))
    const alienMix = settings.mode === 'alien' ? mix : 0
    const telephoneMix = settings.mode === 'telephone' ? mix : 0
    const megaphoneMix = settings.mode === 'megaphone' ? mix : 0
    const echoMix = settings.mode === 'echo' ? mix : 0
    const sceneLevel = Math.max(0, Math.min(1, settings.sceneLevel / 100))
    const tankSceneLevel = settings.mode === 'tank' ? sceneLevel * 0.52 : 0
    const trenchSceneLevel = settings.mode === 'trench' ? sceneLevel * 0.32 : 0
    const trenchEventLevel = settings.mode === 'trench' ? sceneLevel : 0
    const maxToneHz = this.context.sampleRate * 0.45
    const toneHz = Math.max(1_600, Math.min(maxToneHz, settings.toneHz))
    const pitchSemitones = Math.max(-12, Math.min(12, settings.pitchSemitones))

    this.voiceDryGain?.gain.setTargetAtTime(1 - mix, now, 0.025)
    this.robotWetGain?.gain.setTargetAtTime(robotMix, now, 0.025)
    this.radioWetGain?.gain.setTargetAtTime(radioMix, now, 0.025)
    this.tankWetGain?.gain.setTargetAtTime(tankMix, now, 0.025)
    this.tankReflectionGain?.gain.setTargetAtTime(tankMix * 0.055, now, 0.04)
    this.barrelWetGain?.gain.setTargetAtTime(barrelMix, now, 0.025)
    this.barrelReflectionGain?.gain.setTargetAtTime(barrelMix * 0.14, now, 0.04)
    this.barrelReflectionGain2?.gain.setTargetAtTime(barrelMix * 0.075, now, 0.04)
    this.tankSceneGain?.gain.setTargetAtTime(tankSceneLevel, now, 0.12)
    this.trenchSceneGain?.gain.setTargetAtTime(trenchSceneLevel, now, 0.12)
    this.trenchEventGain?.gain.setTargetAtTime(trenchEventLevel, now, 0.12)
    this.pitchWetGain?.gain.setTargetAtTime(pitchMix, now, 0.025)
    this.animeWetGain?.gain.setTargetAtTime(animeMix, now, 0.025)
    this.cryingWetGain?.gain.setTargetAtTime(cryingMix, now, 0.025)
    this.cryingDepth?.gain.setTargetAtTime(cryingIntensity * 0.22, now, 0.04)
    this.cryingOscillator?.frequency.setTargetAtTime(4.2 + cryingIntensity * 2.3, now, 0.04)
    this.cryingNasal?.gain.setTargetAtTime(2.4 + cryingIntensity * 1.8, now, 0.04)
    this.cryingFormant?.gain.setTargetAtTime(1.2 + cryingIntensity * 1.8, now, 0.04)
    this.cryingAir?.gain.setTargetAtTime(0.8 + cryingIntensity * 2.1, now, 0.04)
    this.alienWetGain?.gain.setTargetAtTime(alienMix, now, 0.025)
    this.telephoneWetGain?.gain.setTargetAtTime(telephoneMix, now, 0.025)
    this.megaphoneWetGain?.gain.setTargetAtTime(megaphoneMix, now, 0.025)
    this.echoWetGain?.gain.setTargetAtTime(echoMix, now, 0.025)

    this.robotOscillator?.frequency.setTargetAtTime(Math.max(20, Math.min(140, settings.robotFrequencyHz)), now, 0.04)
    this.alienOscillator?.frequency.setTargetAtTime(Math.max(20, Math.min(140, settings.robotFrequencyHz * 0.78)), now, 0.04)
    if (this.robotShaper) this.robotShaper.curve = makeSaturationCurve(settings.robotDrive)
    if (this.alienShaper) this.alienShaper.curve = makeSaturationCurve(Math.min(100, settings.robotDrive + 18))
    if (this.telephoneShaper) this.telephoneShaper.curve = makeSaturationCurve(12 + settings.robotDrive * 0.42)
    if (this.megaphoneShaper) this.megaphoneShaper.curve = makeSaturationCurve(settings.robotDrive)
    if (this.tankShaper) this.tankShaper.curve = makeSaturationCurve(30 + settings.robotDrive * 0.12)
    if (this.radioShaper) this.radioShaper.curve = makeSaturationCurve(settings.mode === 'trench' ? 62 : 36)
    const resonance = Math.max(0, Math.min(100, settings.robotDrive))
    this.barrelLowPass?.frequency.setTargetAtTime(Math.min(maxToneHz, Math.max(1_200, settings.toneHz)), now, 0.04)
    this.barrelResonance?.Q.setTargetAtTime(1.35 + resonance / 65, now, 0.04)
    this.barrelResonance?.gain.setTargetAtTime(2.5 + resonance * 0.075, now, 0.04)
    this.barrelUpperResonance?.frequency.setTargetAtTime(Math.min(maxToneHz, 1_100 + resonance * 5), now, 0.04)
    this.barrelUpperResonance?.gain.setTargetAtTime(1.8 + resonance * 0.035, now, 0.04)
    this.barrelReflectionDelay2?.delayTime.setTargetAtTime(0.016 + resonance / 20_000, now, 0.04)
    const formantShiftSemitones = Math.max(-6, Math.min(6, settings.formantShiftSemitones))
    const formantRatio = 2 ** (formantShiftSemitones / 12)
    this.animeFormant?.frequency.setTargetAtTime(Math.min(maxToneHz, 2_150 * formantRatio), now, 0.04)
    this.animePresence?.frequency.setTargetAtTime(Math.min(maxToneHz, 3_450 * formantRatio), now, 0.04)
    this.animeAir?.frequency.setTargetAtTime(Math.min(maxToneHz, Math.max(4_500, settings.toneHz)), now, 0.04)

    this.radioHighPass?.frequency.setTargetAtTime(settings.mode === 'trench' ? 380 : 320, now, 0.04)
    this.radioLowPass?.frequency.setTargetAtTime(
      Math.max(1_200, Math.min(settings.mode === 'trench' ? 2_600 : maxToneHz, settings.radioToneHz)),
      now,
      0.04,
    )
    this.telephoneLowPass?.frequency.setTargetAtTime(Math.max(1_600, Math.min(5_000, toneHz)), now, 0.04)
    this.megaphoneLowPass?.frequency.setTargetAtTime(Math.max(2_800, Math.min(8_000, toneHz)), now, 0.04)
    this.echoLowPass?.frequency.setTargetAtTime(Math.max(1_600, Math.min(maxToneHz, toneHz)), now, 0.04)
    this.echoDelay?.delayTime.setTargetAtTime(Math.max(80, Math.min(650, settings.echoDelayMs)) / 1000, now, 0.04)
    this.echoFeedbackGain?.gain.setTargetAtTime(Math.max(0, Math.min(0.72, settings.echoFeedback / 100)), now, 0.04)
    this.pitchFallback?.gain.setTargetAtTime(Math.max(0, Math.min(9, Math.abs(pitchSemitones) * 0.55)), now, 0.04)
    if (this.pitchFallback) this.pitchFallback.type = pitchSemitones < 0 ? 'lowshelf' : 'highshelf'
    this.pitchShifter?.parameters.get('semitones')?.setTargetAtTime(pitchSemitones, now, 0.04)
    this.pitchShifter?.parameters.get('vibratoCents')?.setTargetAtTime(
      settings.mode === 'crying' ? cryingIntensity * 70 : 0,
      now,
      0.04,
    )
    this.pitchShifter?.parameters.get('vibratoRateHz')?.setTargetAtTime(4.2 + cryingIntensity * 2.3, now, 0.04)
  }

  private scheduleTrenchCycle(context: AudioContext, requestedStartTime: number) {
    const assets = this.trenchAudioAssets
    if (!assets || context !== this.context) return

    // Rebuild the battle score on every loop instead of repeating one baked
    // 40-second render; this changes blast type, timing, level, and position.
    const cycleStartTime = Math.max(requestedStartTime, context.currentTime + 0.15)
    for (const event of createTrenchEventSchedule()) {
      this.scheduleTrenchEvent(context, assets, event, cycleStartTime)
    }

    const nextCycleStartTime = cycleStartTime + TRENCH_SCENE_DURATION_SECONDS
    const schedulingLeadSeconds = 1.25
    const delayMs = Math.max(
      50,
      (nextCycleStartTime - schedulingLeadSeconds - context.currentTime) * 1000,
    )
    this.trenchCycleTimer = window.setTimeout(() => {
      this.trenchCycleTimer = null
      this.scheduleTrenchCycle(context, nextCycleStartTime)
    }, delayMs)
  }

  private scheduleTrenchEvent(
    context: AudioContext,
    assets: TrenchAudioAssets,
    event: TrenchEvent,
    cycleStartTime: number,
  ) {
    const eventTime = cycleStartTime + event.startSeconds
    if (event.kind === 'gunfire' || event.kind === 'gunshot') {
      const clip = event.kind === 'gunfire' ? assets.gunfire : assets.gunshot
      if (!clip) return
      this.scheduleTrenchClip(
        context,
        clip,
        eventTime,
        (event.kind === 'gunfire' ? 0.17 : 0.2) * event.gain,
        event.pan,
        event.kind === 'gunfire' ? 3_400 : 2_700,
        event.playbackRate,
      )
      return
    }

    const profile = assets.explosions[event.variant] ?? assets.explosions[0]
    if (!profile?.impact) return

    if (event.variant === 3) {
      this.scheduleTrenchClip(
        context,
        assets.whistle,
        eventTime - assets.whistle.buffer.duration * 0.9,
        0.22 * event.gain,
        event.pan,
        4_200,
        event.playbackRate,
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

  private scheduleTrenchClip(
    context: AudioContext,
    clip: BufferedAudioClip,
    requestedStartTime: number,
    targetPeak: number,
    pan: number,
    lowpassHz: number,
    playbackRate: number,
  ) {
    const output = this.trenchEventGain
    if (!output || clip.peak < 0.000001 || targetPeak <= 0) return

    const startTime = Math.max(requestedStartTime, context.currentTime + 0.005)
    const source = context.createBufferSource()
    source.buffer = clip.buffer
    source.playbackRate.setValueAtTime(Math.max(0.8, Math.min(1.2, playbackRate)), startTime)
    const lowpass = context.createBiquadFilter()
    lowpass.type = 'lowpass'
    lowpass.frequency.setValueAtTime(
      Math.max(200, Math.min(context.sampleRate * 0.45, lowpassHz)),
      startTime,
    )
    lowpass.Q.value = 0.72
    const stereoPanner = context.createStereoPanner()
    stereoPanner.pan.setValueAtTime(Math.max(-1, Math.min(1, pan)), startTime)
    const gain = context.createGain()
    gain.gain.setValueAtTime(Math.min(8, targetPeak / clip.peak), startTime)

    source.connect(lowpass)
    lowpass.connect(stereoPanner)
    stereoPanner.connect(gain)
    gain.connect(output)
    const nodes = [lowpass, stereoPanner, gain]
    this.trenchScheduledSources.set(source, nodes)
    source.onended = () => {
      this.trenchScheduledSources.delete(source)
      source.disconnect()
      for (const node of nodes) node.disconnect()
    }

    try {
      source.start(startTime)
    } catch {
      source.onended = null
      this.trenchScheduledSources.delete(source)
      source.disconnect()
      for (const node of nodes) node.disconnect()
    }
  }

  private stopTrenchEvents() {
    if (this.trenchCycleTimer !== null) {
      window.clearTimeout(this.trenchCycleTimer)
      this.trenchCycleTimer = null
    }

    for (const [source, nodes] of this.trenchScheduledSources) {
      source.onended = null
      try { source.stop() } catch { /* The event may have already ended. */ }
      source.disconnect()
      for (const node of nodes) node.disconnect()
    }
    this.trenchScheduledSources.clear()
  }

  private startMeterLoop() {
    if (!this.inputAnalyser || !this.outputAnalyser || !this.gate || !this.context) return
    const inputData = new Float32Array(this.inputAnalyser.fftSize)
    const outputData = new Float32Array(this.outputAnalyser.fftSize)

    this.tickId = window.setInterval(() => {
      if (!this.inputAnalyser || !this.outputAnalyser || !this.gate || !this.context) return
      this.inputAnalyser.getFloatTimeDomainData(inputData)
      this.outputAnalyser.getFloatTimeDomainData(outputData)
      const inputLevel = readLevel(inputData)
      const outputLevel = readLevel(outputData)
      const nowMs = performance.now()
      const threshold = this.controls.gateThresholdDb

      if (!this.controls.gateEnabled) {
        this.gateOpen = true
      } else if (inputLevel.rmsDb > threshold) {
        this.gateOpen = true
        this.gateHoldUntil = nowMs + this.controls.gateHoldMs
      } else if (nowMs > this.gateHoldUntil && inputLevel.rmsDb < threshold - 3) {
        this.gateOpen = false
      }

      const gateTimeConstant = Math.max(1, this.gateOpen ? this.controls.gateAttackMs : this.controls.gateReleaseMs) / 1000
      this.gate.gain.setTargetAtTime(this.gateOpen ? 1 : 0.0001, this.context.currentTime, gateTimeConstant)

      const pointCount = 20
      for (let i = 0; i < pointCount; i += 1) {
        const sampleIndex = Math.floor(i * inputData.length / pointCount)
        this.waveformBuffer[this.waveformCursor] = inputData[sampleIndex] ?? 0
        this.waveformCursor = (this.waveformCursor + 1) % this.waveformBuffer.length
      }
      const waveform = Array.from(this.waveformBuffer, (_sample, index) => this.waveformBuffer[(this.waveformCursor + index) % this.waveformBuffer.length] ?? 0)

      const snapshot: AudioMeterSnapshot = {
        waveform,
        inputDb: inputLevel.rmsDb,
        peakDb: inputLevel.peakDb,
        outputDb: outputLevel.rmsDb,
      }
      this.latestSnapshot = snapshot
      this.meterListeners.forEach((listener) => listener(snapshot))
    }, 40)
  }
}
