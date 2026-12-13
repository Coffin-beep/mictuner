export interface AudioDeviceReference {
  deviceId: string
  label: string
}

export interface WindowsVbCableEndpoints {
  inputForTargetApp: AudioDeviceReference | null
  outputForMicTune: AudioDeviceReference | null
}

export type WindowsVbCableRouteState = 'cable-missing' | 'select-output' | 'ready'

export function isMicTuneDiscordRouteOutputDevice(label: string): boolean
export function isVbCablePlaybackEndpoint(label: string): boolean
export function isVbCableCaptureEndpoint(label: string): boolean
export function isApplicationRouteOutputDevice(label: string): boolean
export function findWindowsVbCableEndpoints(
  inputDevices?: AudioDeviceReference[],
  outputDevices?: AudioDeviceReference[],
): WindowsVbCableEndpoints
export function getWindowsVbCableRouteState(
  inputDevices?: AudioDeviceReference[],
  outputDevices?: AudioDeviceReference[],
  selectedOutputDeviceId?: string,
): WindowsVbCableRouteState
