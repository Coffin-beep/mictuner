const { contextBridge, ipcRenderer } = require('electron')

contextBridge.exposeInMainWorld('mictuner', {
  platform: process.platform,
  version: ipcRenderer.sendSync('mictuner:version'),
  windowAction: (action) => ipcRenderer.send('mictuner:window', action),
})
