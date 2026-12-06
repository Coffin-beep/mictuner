const { app, BrowserWindow, ipcMain, nativeTheme, session, Menu, Tray } = require('electron')
const { autoUpdater } = require('electron-updater')
const path = require('node:path')

let mainWindow
let tray
let isQuitting = false
let updateStartupTimer
let updateCheckInterval

function setupAutoUpdates() {
  if (!app.isPackaged) return

  autoUpdater.autoDownload = true
  autoUpdater.autoInstallOnAppQuit = true
  autoUpdater.on('update-available', (info) => {
    console.info(`MicTune ${info.version} доступен; загрузка началась в фоне.`)
  })
  autoUpdater.on('update-not-available', () => {
    console.info('MicTune уже обновлён до последней версии.')
  })
  autoUpdater.on('update-downloaded', (info) => {
    console.info(`MicTune ${info.version} загружен и будет установлен при выходе.`)
    if (updateStartupTimer) clearTimeout(updateStartupTimer)
    if (updateCheckInterval) clearInterval(updateCheckInterval)
    updateStartupTimer = null
    updateCheckInterval = null
  })
  autoUpdater.on('error', (error) => {
    console.warn('Не удалось проверить обновления MicTune:', error?.message ?? String(error))
  })

  const checkForUpdates = () => {
    autoUpdater.checkForUpdatesAndNotify({
      title: 'MicTune — обновление готово',
      body: 'Версия {version} загружена и установится при следующем завершении работы.',
    }).catch(() => {
      // The updater emits detailed failures through the error listener above.
    })
  }

  updateStartupTimer = setTimeout(checkForUpdates, 8_000)
  updateStartupTimer.unref?.()
  updateCheckInterval = setInterval(checkForUpdates, 6 * 60 * 60 * 1_000)
  updateCheckInterval.unref?.()
  app.once('before-quit', () => {
    if (updateStartupTimer) clearTimeout(updateStartupTimer)
    if (updateCheckInterval) clearInterval(updateCheckInterval)
  })
}

function showMainWindow() {
  if (!mainWindow || mainWindow.isDestroyed()) {
    createWindow()
    return
  }

  if (mainWindow.isMinimized()) mainWindow.restore()
  mainWindow.setSkipTaskbar(false)
  mainWindow.show()
  mainWindow.focus()
}

function hideToTray(window = mainWindow) {
  if (!window || window.isDestroyed()) return false

  if (!tray) {
    try {
      tray = new Tray(path.join(__dirname, 'assets', 'tray.png'))
      tray.setToolTip('MicTune — настройка микрофона')
      tray.setContextMenu(Menu.buildFromTemplate([
        { label: 'Открыть MicTune', click: showMainWindow },
        {
          label: 'Свернуть в трей',
          click: () => {
            if (mainWindow && !hideToTray(mainWindow)) mainWindow.minimize()
          },
        },
        { type: 'separator' },
        {
          label: 'Завершить работу',
          click: () => {
            isQuitting = true
            app.quit()
          },
        },
      ]))
      tray.on('click', showMainWindow)
      tray.on('double-click', showMainWindow)
    } catch (error) {
      console.error('Не удалось создать значок MicTune в системном трее:', error)
      tray = null
      return false
    }
  }

  window.setSkipTaskbar(true)
  window.hide()
  return true
}

function createWindow() {
  if (mainWindow && !mainWindow.isDestroyed()) {
    showMainWindow()
    return mainWindow
  }

  mainWindow = new BrowserWindow({
    width: 1440,
    height: 920,
    minWidth: 1024,
    minHeight: 720,
    show: false,
    backgroundColor: '#151813',
    title: 'MicTune',
    autoHideMenuBar: true,
    frame: false,
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      backgroundThrottling: false,
    },
  })

  mainWindow.once('ready-to-show', () => {
    if (!mainWindow || isQuitting) return
    mainWindow.setSkipTaskbar(false)
    mainWindow.show()
  })
  mainWindow.on('minimize', (event) => {
    if (isQuitting) return
    if (hideToTray(mainWindow)) event.preventDefault()
  })
  mainWindow.on('closed', () => {
    mainWindow = null
  })

  const devUrl = process.env.VITE_DEV_SERVER_URL
  if (devUrl) {
    mainWindow.loadURL(devUrl)
  } else {
    mainWindow.loadFile(path.join(__dirname, '..', 'dist', 'index.html'))
  }

  return mainWindow
}

app.whenReady().then(() => {
  app.setAppUserModelId('studio.mictuner.desktop')
  nativeTheme.themeSource = 'dark'

  // Electron asks for microphone access through this handler. The renderer still
  // requests the permission explicitly through getUserMedia when the user connects.
  session.defaultSession.setPermissionRequestHandler((_webContents, permission, callback) => {
    callback(permission === 'media' || permission === 'microphone' || permission === 'speaker-selection')
  })
  session.defaultSession.setPermissionCheckHandler((_webContents, permission) => {
    return permission === 'media' || permission === 'microphone' || permission === 'speaker-selection'
  })

  ipcMain.on('mictuner:version', (event) => {
    event.returnValue = app.getVersion()
  })

  ipcMain.on('mictuner:window', (event, action) => {
    const window = BrowserWindow.fromWebContents(event.sender)
    if (!window) return

    if (action === 'minimize') window.minimize()
    if (action === 'maximize') {
      if (window.isMaximized()) window.unmaximize()
      else window.maximize()
    }
    if (action === 'close') window.close()
  })

  createWindow()
  setupAutoUpdates()

  app.on('activate', showMainWindow)
  app.on('before-quit', () => {
    isQuitting = true
    if (tray) {
      tray.destroy()
      tray = null
    }
  })
})

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit()
})
