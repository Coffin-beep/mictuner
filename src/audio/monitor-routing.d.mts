export function hasSeparateMonitorOutput(outputDeviceId?: string, monitorDeviceId?: string): boolean
export function normalizeMonitorVolume(value: number, fallback?: number): number
export function getAudioRoutingGains(
  outputEnabled: boolean,
  monitoringEnabled: boolean,
  hasSeparateOutput: boolean,
  monitorVolume?: number,
): { outputRouteGain: number; monitorGain: number }
