const { contextBridge, ipcRenderer } = require('electron')

contextBridge.exposeInMainWorld('mictuner', {
  platform: process.platform,
  version: process.env.npm_package_version || '0.1.0',
  windowAction: (action) => ipcRenderer.send('mictuner:window', action),
})
