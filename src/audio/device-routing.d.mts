export interface AudioDeviceReference {
  deviceId: string
  label: string
}

export interface WindowsMicTuneEndpoints {
  targetAppInput: AudioDeviceReference | null
  micTuneOutput: AudioDeviceReference | null
}

export type WindowsMicTuneRouteState = 'driver-missing' | 'select-output' | 'ready'

export function isMicTuneVirtualOutputDevice(label: string): boolean
export function isMicTuneVirtualInputDevice(label: string): boolean
export function findWindowsMicTuneEndpoints(
  inputDevices?: AudioDeviceReference[],
  outputDevices?: AudioDeviceReference[],
): WindowsMicTuneEndpoints
export function getWindowsMicTuneRouteState(
  inputDevices?: AudioDeviceReference[],
  outputDevices?: AudioDeviceReference[],
  selectedOutputDeviceId?: string,
): WindowsMicTuneRouteState
