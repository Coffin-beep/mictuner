const compactDeviceName = (value = '') => String(value).toLowerCase().replace(/[^a-z0-9]/g, '')

const isMicTuneVirtualEndpoint = (label) => {
  const name = compactDeviceName(label)
  return name.includes('mictune') && name.includes('virtual')
}

export const isMicTuneVirtualOutputDevice = (label) => {
  const name = compactDeviceName(label)
  return (isMicTuneVirtualEndpoint(label) && /virtual(output|speaker|render)/.test(name))
    || name.includes('mictunediscord')
}

export const isMicTuneVirtualInputDevice = (label) => {
  const name = compactDeviceName(label)
  return isMicTuneVirtualEndpoint(label) && /virtual(microphone|mic|input|capture)/.test(name)
}

// Windows exposes MicTune's virtual route as a render endpoint for the app
// and a capture endpoint for Discord, OBS, games, and other target apps.
export function findWindowsMicTuneEndpoints(inputDevices = [], outputDevices = []) {
  return {
    targetAppInput: inputDevices.find((device) => isMicTuneVirtualInputDevice(device.label)) ?? null,
    micTuneOutput: outputDevices.find((device) => isMicTuneVirtualOutputDevice(device.label)) ?? null,
  }
}

export function getWindowsMicTuneRouteState(inputDevices = [], outputDevices = [], selectedOutputDeviceId = '') {
  const endpoints = findWindowsMicTuneEndpoints(inputDevices, outputDevices)
  if (!endpoints.targetAppInput || !endpoints.micTuneOutput) return 'driver-missing'
  return endpoints.micTuneOutput.deviceId === selectedOutputDeviceId ? 'ready' : 'select-output'
}
