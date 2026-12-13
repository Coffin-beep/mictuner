const compactDeviceName = (label = '') => String(label).toLowerCase().replace(/[^a-z0-9]/g, '')

export const isMicTuneDiscordRouteOutputDevice = (label) =>
  compactDeviceName(label).includes('mictunediscord')

export const isVbCablePlaybackEndpoint = (label) => {
  const name = compactDeviceName(label)
  return name.includes('vbaudio') && name.includes('cableinput')
}

export const isVbCableCaptureEndpoint = (label) => {
  const name = compactDeviceName(label)
  return name.includes('vbaudio') && name.includes('cableoutput')
}

export const isApplicationRouteOutputDevice = (label) =>
  isMicTuneDiscordRouteOutputDevice(label) || isVbCablePlaybackEndpoint(label)

export function findWindowsVbCableEndpoints(inputDevices = [], outputDevices = []) {
  return {
    inputForTargetApp: inputDevices.find((device) => isVbCableCaptureEndpoint(device.label)) ?? null,
    outputForMicTune: outputDevices.find((device) => isVbCablePlaybackEndpoint(device.label)) ?? null,
  }
}

export function getWindowsVbCableRouteState(inputDevices = [], outputDevices = [], selectedOutputDeviceId = '') {
  const endpoints = findWindowsVbCableEndpoints(inputDevices, outputDevices)
  if (!endpoints.inputForTargetApp || !endpoints.outputForMicTune) return 'cable-missing'
  return endpoints.outputForMicTune.deviceId === selectedOutputDeviceId ? 'ready' : 'select-output'
}
