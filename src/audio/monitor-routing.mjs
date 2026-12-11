const normalizeDeviceId = (deviceId = '') => (deviceId === '' || deviceId === 'default' ? 'default' : deviceId)

// The main route already plays to its selected sink. Do not mirror a second
// copy to that same sink, where it would make the monitored signal louder.
export function hasSeparateMonitorOutput(outputDeviceId = '', monitorDeviceId = '') {
  return normalizeDeviceId(outputDeviceId) !== normalizeDeviceId(monitorDeviceId)
}
