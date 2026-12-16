const { contextBridge, ipcRenderer } = require('electron')

contextBridge.exposeInMainWorld('mictuner', {
  platform: process.platform,
  version: ipcRenderer.sendSync('mictuner:version'),
  windowAction: (action) => ipcRenderer.send('mictuner:window', action),
  resolveCloseAction: (action) => ipcRenderer.invoke('mictuner:close:respond', action),
  onCloseRequest: (callback) => {
    const listener = () => callback()
    ipcRenderer.on('mictuner:close:request', listener)
    return () => ipcRenderer.removeListener('mictuner:close:request', listener)
  },
  openMiniMode: () => ipcRenderer.invoke('mictuner:mini:open'),
  restoreMainWindow: () => ipcRenderer.invoke('mictuner:mini:restore-main'),
  closeMiniMode: () => ipcRenderer.invoke('mictuner:mini:close'),
  getMiniState: () => ipcRenderer.invoke('mictuner:mini:state:get'),
  publishMiniState: (state) => ipcRenderer.send('mictuner:mini:state:publish', state),
  sendMiniCommand: (command) => ipcRenderer.send('mictuner:mini:command', command),
  onMiniState: (callback) => {
    const listener = (_event, state) => callback(state)
    ipcRenderer.on('mictuner:mini:state:changed', listener)
    return () => ipcRenderer.removeListener('mictuner:mini:state:changed', listener)
  },
  onMiniCommand: (callback) => {
    const listener = (_event, command) => callback(command)
    ipcRenderer.on('mictuner:mini:command:deliver', listener)
    return () => ipcRenderer.removeListener('mictuner:mini:command:deliver', listener)
  },
  getAppStatus: () => ipcRenderer.invoke('mictuner:status:get'),
  refreshAppStatus: () => ipcRenderer.invoke('mictuner:status:refresh'),
  openReleases: () => ipcRenderer.invoke('mictuner:releases:open'),
  installUpdate: () => ipcRenderer.invoke('mictuner:update:install'),
  openWindowsSoundSettings: () => ipcRenderer.invoke('mictuner:windows:open-sound-settings'),
  openBlackHoleWebsite: () => ipcRenderer.invoke('mictuner:macos:open-blackhole-website'),
  setupDiscordAudio: () => ipcRenderer.invoke('mictuner:discord:setup-audio'),
  onAppStatus: (callback) => {
    const listener = (_event, status) => callback(status)
    ipcRenderer.on('mictuner:status:changed', listener)
    return () => ipcRenderer.removeListener('mictuner:status:changed', listener)
  },
})
