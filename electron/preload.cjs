const { contextBridge, ipcRenderer } = require('electron')

contextBridge.exposeInMainWorld('mictuner', {
  platform: process.platform,
  version: ipcRenderer.sendSync('mictuner:version'),
  windowAction: (action) => ipcRenderer.send('mictuner:window', action),
  getAppStatus: () => ipcRenderer.invoke('mictuner:status:get'),
  refreshAppStatus: () => ipcRenderer.invoke('mictuner:status:refresh'),
  openReleases: () => ipcRenderer.invoke('mictuner:releases:open'),
  installUpdate: () => ipcRenderer.invoke('mictuner:update:install'),
  openWindowsSoundSettings: () => ipcRenderer.invoke('mictuner:windows:open-sound-settings'),
  openWindowsVirtualCableWebsite: () => ipcRenderer.invoke('mictuner:windows:open-virtual-cable-website'),
  openBlackHoleWebsite: () => ipcRenderer.invoke('mictuner:macos:open-blackhole-website'),
  setupDiscordAudio: () => ipcRenderer.invoke('mictuner:discord:setup-audio'),
  onAppStatus: (callback) => {
    const listener = (_event, status) => callback(status)
    ipcRenderer.on('mictuner:status:changed', listener)
    return () => ipcRenderer.removeListener('mictuner:status:changed', listener)
  },
})
