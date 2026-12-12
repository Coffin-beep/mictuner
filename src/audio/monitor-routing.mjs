const normalizeDeviceId = (deviceId = '') => (deviceId === '' || deviceId === 'default' ? 'default' : deviceId)
const MONITOR_ROUTE_GAIN = 0.55

// The main route already plays to its selected sink. Do not mirror a second
// copy to that same sink, where it would make the monitored signal louder.
export function hasSeparateMonitorOutput(outputDeviceId = '', monitorDeviceId = '') {
  return normalizeDeviceId(outputDeviceId) !== normalizeDeviceId(monitorDeviceId)
}

export function normalizeMonitorVolume(value, fallback = 100) {
  const normalizedFallback = Number.isFinite(fallback) ? Math.max(0, Math.min(100, fallback)) : 100
  return Number.isFinite(value) ? Math.max(0, Math.min(100, value)) : normalizedFallback
}

// Keep the target-app route at its established level when headphones use a
// separate sink. When both sinks are the same, the route is the headphone path,
// so apply the volume setting there instead of creating a duplicate copy.
export function getMonitoringGains(enabled, hasSeparateOutput, monitorVolume = 100) {
  if (!enabled) return { outputRouteGain: 0, monitorGain: 0 }

  const volumeGain = MONITOR_ROUTE_GAIN * (normalizeMonitorVolume(monitorVolume) / 100)
  return {
    outputRouteGain: hasSeparateOutput ? MONITOR_ROUTE_GAIN : volumeGain,
    monitorGain: hasSeparateOutput ? volumeGain : 0,
  }
}
