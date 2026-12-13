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
import { VoiceEffectRack } from './effects/voice-effect-rack'
import { getMonitoringGains, hasSeparateMonitorOutput, normalizeMonitorVolume } from './monitor-routing.mjs'

const dbToGain = (db: number) => Math.pow(10, db / 20)
const toDb = (amplitude: number) => (amplitude > 0.000001 ? 20 * Math.log10(amplitude) : Number.NEGATIVE_INFINITY)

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
  private voiceEffectRack: VoiceEffectRack | null = null
  private processedPathGain: GainNode | null = null
  private bypassPathGain: GainNode | null = null
  private bypassEnabled = false
  private outputGain: GainNode | null = null
  private masterLimiter: DynamicsCompressorNode | null = null
  private muteGain: GainNode | null = null
  private muted = false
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

  get isMuted() {
    return this.muted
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
    this.stream = stream
    this.context = context

    let complete = false
    try {
      await context.resume()

      let pitchWorkletAvailable = false
      if (context.audioWorklet && typeof AudioWorkletNode !== 'undefined') {
        try {
          const workletUrl = new URL(`${import.meta.env.BASE_URL}audio/pitch-shifter-processor.js`, window.location.href)
          await context.audioWorklet.addModule(workletUrl.href)
          pitchWorkletAvailable = true
        } catch {
          // Pitch-based effects fall back to a lightweight tone filter if the worklet is unavailable.
        }
      }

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
      const processedPathGain = context.createGain()
      const bypassPathGain = context.createGain()
      const outputGain = context.createGain()
      const masterLimiter = context.createDynamicsCompressor()
      const muteGain = context.createGain()
      const outputRouteGain = context.createGain()
      const outputAnalyser = context.createAnalyser()
      const monitorGain = context.createGain()
      const monitorDestination = context.createMediaStreamDestination()
      const monitorAudioElement = document.createElement('audio')
      const recordDestination = context.createMediaStreamDestination()

      monitorAudioElement.preload = 'none'
      monitorAudioElement.volume = 1
      monitorAudioElement.srcObject = monitorDestination.stream
      monitorGain.gain.value = 0
      muteGain.gain.value = this.muted ? 0 : 1
      outputRouteGain.gain.value = 0
      processedPathGain.gain.value = this.bypassEnabled ? 0 : 1
      bypassPathGain.gain.value = this.bypassEnabled ? 1 : 0
      inputAnalyser.fftSize = 2_048
      inputAnalyser.smoothingTimeConstant = 0.18
      outputAnalyser.fftSize = 1_024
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
      presenceEq.frequency.value = 3_200
      presenceEq.Q.value = 0.9
      airEq.type = 'highshelf'
      airEq.frequency.value = 8_500

      source.connect(inputGain)
      inputGain.connect(inputAnalyser)
      inputGain.connect(gate)
      gate.connect(lowCut)
      lowCut.connect(lowEq)
      lowEq.connect(bodyEq)
      bodyEq.connect(presenceEq)
      presenceEq.connect(airEq)
      airEq.connect(compressor)

      const voiceEffectRack = new VoiceEffectRack(context, compressor, processedPathGain, pitchWorkletAvailable)
      inputGain.connect(bypassPathGain)
      processedPathGain.connect(outputGain)
      bypassPathGain.connect(outputGain)
      outputGain.connect(masterLimiter)
      masterLimiter.connect(outputAnalyser)
      masterLimiter.connect(muteGain)
      // Keep the target-app route opt-in; mirror the same limited mix through a
      // separate media element so headphone selection does not redirect output.
      muteGain.connect(outputRouteGain)
      outputRouteGain.connect(context.destination)
      muteGain.connect(monitorGain)
      monitorGain.connect(monitorDestination)
      muteGain.connect(recordDestination)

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
      this.voiceEffectRack = voiceEffectRack
      this.processedPathGain = processedPathGain
      this.bypassPathGain = bypassPathGain
      this.outputGain = outputGain
      this.masterLimiter = masterLimiter
      this.muteGain = muteGain
      this.outputRouteGain = outputRouteGain
      this.monitorGain = monitorGain
      this.monitorDestination = monitorDestination
      this.monitorAudioElement = monitorAudioElement
      this.recordDestination = recordDestination
      this.outputDeviceId = ''
      this.monitorDeviceId = ''
      this.monitoringEnabled = false
      this.controls = { ...settings }
      this.captureControls = { ...captureSettings }
      this.voiceControls = { ...voiceSettings }
      this.gateOpen = true
      this.waveformBuffer.fill(0)
      this.waveformCursor = 0
      this.applySettings(settings)
      this.applyVoiceSettings(voiceSettings)
      this.startMeterLoop()
      complete = true

      return {
        deviceId: stream.getAudioTracks()[0]?.getSettings().deviceId ?? deviceId ?? '',
        label: stream.getAudioTracks()[0]?.label ?? 'Микрофон',
      }
    } finally {
      if (!complete) await this.disconnect()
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

  setMuted(enabled: boolean) {
    this.muted = enabled
    if (!this.context || !this.muteGain) return

    const now = this.context.currentTime
    this.muteGain.gain.cancelScheduledValues(now)
    this.muteGain.gain.setTargetAtTime(enabled ? 0 : 1, now, 0.012)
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
    this.recordDestination?.stream.getTracks().forEach((track) => track.stop())
    this.recordDestination = null
    this.outputDeviceId = ''
    this.monitorDeviceId = ''
    this.monitoringEnabled = false

    this.stream?.getTracks().forEach((track) => track.stop())
    this.stream = null
    this.source?.disconnect()
    this.source = null
    this.voiceEffectRack?.dispose()
    this.voiceEffectRack = null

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
    this.processedPathGain = null
    this.bypassPathGain = null
    this.outputGain = null
    this.masterLimiter = null
    this.muteGain = null
    this.outputRouteGain = null
    this.monitorGain = null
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
    this.voiceEffectRack?.update(settings)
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

      const gateTimeConstant = Math.max(1, this.gateOpen ? this.controls.gateAttackMs : this.controls.gateReleaseMs) / 1_000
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
