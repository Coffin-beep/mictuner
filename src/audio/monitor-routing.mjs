const normalizeDeviceId = (deviceId = '') => (deviceId === '' || deviceId === 'default' ? 'default' : deviceId)
const OUTPUT_ROUTE_GAIN = 0.55

// The main route already plays to its selected sink. Do not mirror a second
// copy to that same sink, where it would make the monitored signal louder.
export function hasSeparateMonitorOutput(outputDeviceId = '', monitorDeviceId = '') {
  return normalizeDeviceId(outputDeviceId) !== normalizeDeviceId(monitorDeviceId)
}

export function normalizeMonitorVolume(value, fallback = 100) {
  const normalizedFallback = Number.isFinite(fallback) ? Math.max(0, Math.min(100, fallback)) : 100
  return Number.isFinite(value) ? Math.max(0, Math.min(100, value)) : normalizedFallback
}

// Keep the app route and local monitoring independent when they use separate
// devices. If they share one device, use a single path to avoid duplicate audio;
// the monitor volume then controls that shared path while monitoring is enabled.
export function getAudioRoutingGains(outputEnabled, monitoringEnabled, hasSeparateOutput, monitorVolume = 100) {
  const monitorVolumeGain = OUTPUT_ROUTE_GAIN * (normalizeMonitorVolume(monitorVolume) / 100)
  if (hasSeparateOutput) {
    return {
      outputRouteGain: outputEnabled ? OUTPUT_ROUTE_GAIN : 0,
      monitorGain: monitoringEnabled ? monitorVolumeGain : 0,
    }
  }

  return {
    outputRouteGain: outputEnabled || monitoringEnabled
      ? monitoringEnabled ? monitorVolumeGain : OUTPUT_ROUTE_GAIN
      : 0,
    monitorGain: 0,
  }
}
