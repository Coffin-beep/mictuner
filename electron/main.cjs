const { app, BrowserWindow, dialog, ipcMain, nativeTheme, session, Menu, Tray, shell, screen } = require('electron')
const { autoUpdater } = require('electron-updater')
const { execFile } = require('node:child_process')
const { promisify } = require('node:util')
const path = require('node:path')
const execFileAsync = promisify(execFile)
const { setupLinuxDiscordAudio: createLinuxDiscordAudio, unloadLinuxDiscordAudio } = require('./discord-audio.cjs')
const { formatUpdaterError } = require('./updater-errors.cjs')
const { configureUpdaterFeed } = require('./updater-config.cjs')
const { EMPTY_MINI_OVERLAY_STATE, isMiniOverlayCommand, normalizeMiniOverlayState } = require('./mini-mode.cjs')
const { createMainWindowCloseHandler } = require('./window-close.cjs')

let mainWindow
let miniWindow
let miniOverlayState = normalizeMiniOverlayState(EMPTY_MINI_OVERLAY_STATE)
let tray
let isQuitting = false
let updateStartupTimer
let updateCheckInterval
let updateCheckInFlight = null
let repositoryCheckInFlight = null
let linuxDiscordAudioModuleId = null
let repositoryCheckedAtMs = 0

const RELEASES_PAGE_URL = 'https://github.com/Coffin-beep/mictuner/releases'
const BLACKHOLE_WEBSITE_URL = 'https://existential.audio/blackhole/'
const RELEASES_API_URL = 'https://api.github.com/repos/Coffin-beep/mictuner/releases?per_page=1'
const REPOSITORY_CACHE_MS = 5 * 60 * 1000

const handleMainWindowClose = createMainWindowCloseHandler({
  app,
  dialog,
  hideToTray,
  isQuitting: () => isQuitting,
  setQuitting: (value) => { isQuitting = value },
  onTrayFailure: (window) => {
    if (!window || window.isDestroyed()) return
    void dialog.showMessageBox(window, {
      type: 'error',
      title: 'Не удалось свернуть MicTune',
      message: 'Не удалось создать значок MicTune в системном трее.',
      detail: 'Окно останется открытым. Попробуйте снова или закройте приложение полностью.',
      buttons: ['Понятно'],
      defaultId: 0,
    }).catch((error) => console.error('Не удалось показать ошибку сворачивания MicTune:', error?.message ?? String(error)))
  },
  onError: (error) => console.error('Не удалось показать варианты закрытия MicTune:', error?.message ?? String(error)),
})

let updateStatus = {
  phase: 'idle',
  currentVersion: app.getVersion(),
  latestVersion: null,
  progress: null,
  checkedAt: null,
  error: null,
}
let repositoryStatus = {
  phase: 'checking',
  latestRelease: null,
  checkedAt: null,
  error: null,
}

function getAppStatus() {
  return {
    update: { ...updateStatus, currentVersion: app.getVersion() },
    repository: {
      ...repositoryStatus,
      latestRelease: repositoryStatus.latestRelease ? { ...repositoryStatus.latestRelease } : null,
    },
  }
}

function publishAppStatus() {
  if (!mainWindow || mainWindow.isDestroyed()) return
  mainWindow.webContents.send('mictuner:status:changed', getAppStatus())
}

function setUpdateStatus(nextStatus) {
  updateStatus = { ...updateStatus, ...nextStatus, currentVersion: app.getVersion() }
  publishAppStatus()
}

function setRepositoryStatus(nextStatus) {
  repositoryStatus = { ...repositoryStatus, ...nextStatus }
  if (repositoryStatus.checkedAt) repositoryCheckedAtMs = Date.now()
  publishAppStatus()
}

function getReleasePageUrl(tagName) {
  if (typeof tagName !== 'string' || !/^v?\d+\.\d+\.\d+$/.test(tagName)) return RELEASES_PAGE_URL
  return `https://github.com/Coffin-beep/mictuner/releases/tag/${encodeURIComponent(tagName)}`
}

async function setupLinuxDiscordAudio() {
  const route = await createLinuxDiscordAudio({ platform: process.platform, execFileAsync })
  if (route.moduleId) linuxDiscordAudioModuleId = route.moduleId
  return { sinkName: route.sinkName, created: route.created }
}

function disposeLinuxDiscordAudio() {
  if (!linuxDiscordAudioModuleId) return
  const result = unloadLinuxDiscordAudio(linuxDiscordAudioModuleId)
  if (!result.ok) console.warn('Не удалось удалить временный маршрут MicTune-Discord:', result.error)
  linuxDiscordAudioModuleId = null
}

async function refreshRepositoryStatus(force = false) {
  if (repositoryCheckInFlight) return repositoryCheckInFlight
  if (!force && repositoryStatus.checkedAt && Date.now() - repositoryCheckedAtMs < REPOSITORY_CACHE_MS) {
    return repositoryStatus
  }

  setRepositoryStatus({ phase: 'checking', error: null })
  repositoryCheckInFlight = (async () => {
    const controller = new AbortController()
    const timeout = setTimeout(() => controller.abort(), 10_000)
    try {
      const response = await fetch(RELEASES_API_URL, {
        headers: {
          Accept: 'application/vnd.github+json',
          'User-Agent': `MicTune/${app.getVersion()}`,
          'X-GitHub-Api-Version': '2022-11-28',
        },
        signal: controller.signal,
      })
      if (!response.ok) throw new Error(`GitHub API returned ${response.status}`)

      const releases = await response.json()
      const latestRelease = Array.isArray(releases)
        ? releases.find((release) => release && !release.draft && release.tag_name && release.html_url)
        : null
      if (!latestRelease) {
        setRepositoryStatus({ phase: 'none', latestRelease: null, checkedAt: new Date().toISOString(), error: null })
        return repositoryStatus
      }

      setRepositoryStatus({
        phase: 'available',
        latestRelease: {
          tagName: latestRelease.tag_name,
          url: getReleasePageUrl(latestRelease.tag_name),
          publishedAt: latestRelease.published_at ?? null,
          prerelease: Boolean(latestRelease.prerelease),
        },
        checkedAt: new Date().toISOString(),
        error: null,
      })
      return repositoryStatus
    } catch (error) {
      console.warn('Не удалось проверить опубликованные релизы MicTune:', error?.message ?? String(error))
      setRepositoryStatus({
        phase: 'error',
        checkedAt: new Date().toISOString(),
        error: 'Не удалось получить статус релизов GitHub. Проверьте подключение и попробуйте позже.',
      })
      return repositoryStatus
    } finally {
      clearTimeout(timeout)
      repositoryCheckInFlight = null
    }
  })()

  return repositoryCheckInFlight
}

async function checkForUpdates() {
  if (!app.isPackaged) {
    setUpdateStatus({ phase: 'not-installed', progress: null, error: null })
    return getAppStatus()
  }
  if (updateCheckInFlight) return updateCheckInFlight
  if (repositoryStatus.phase === 'none') {
    setUpdateStatus({ phase: 'no-release', latestVersion: null, progress: null, checkedAt: repositoryStatus.checkedAt, error: null })
    return getAppStatus()
  }
  if (['available', 'downloading', 'downloaded'].includes(updateStatus.phase)) return getAppStatus()

  setUpdateStatus({ phase: 'checking', progress: null, checkedAt: null, error: null })
  updateCheckInFlight = (async () => {
    try {
      await autoUpdater.checkForUpdatesAndNotify({
        title: 'MicTune — обновление готово',
        body: 'Версия {version} загружена и установится при следующем завершении работы.',
      })
    } catch (error) {
      console.warn('Не удалось проверить обновления MicTune:', error?.message ?? String(error))
      setUpdateStatus({
        phase: 'error',
        checkedAt: new Date().toISOString(),
        error: formatUpdaterError(error),
      })
    } finally {
      updateCheckInFlight = null
    }
    return getAppStatus()
  })()

  return updateCheckInFlight
}

async function refreshAppStatus(force = true) {
  await refreshRepositoryStatus(force)
  await checkForUpdates()
  return getAppStatus()
}

function setupAutoUpdates() {
  if (!app.isPackaged) {
    setUpdateStatus({ phase: 'not-installed', progress: null, error: null })
    return
  }

  configureUpdaterFeed(autoUpdater, app.getVersion())
  autoUpdater.autoDownload = true
  autoUpdater.autoInstallOnAppQuit = true
  autoUpdater.on('checking-for-update', () => {
    setUpdateStatus({ phase: 'checking', progress: null, checkedAt: null, error: null })
  })
  autoUpdater.on('update-available', (info) => {
    console.info(`MicTune ${info.version} доступен; загрузка началась в фоне.`)
    setUpdateStatus({ phase: 'available', latestVersion: info.version, progress: 0, checkedAt: new Date().toISOString(), error: null })
  })
  autoUpdater.on('download-progress', (progress) => {
    setUpdateStatus({ phase: 'downloading', progress: Math.max(0, Math.min(100, Math.round(progress.percent))), error: null })
  })
  autoUpdater.on('update-not-available', (info) => {
    console.info('MicTune уже обновлён до последней версии.')
    setUpdateStatus({
      phase: 'up-to-date',
      latestVersion: info?.version ?? app.getVersion(),
      progress: null,
      checkedAt: new Date().toISOString(),
      error: null,
    })
  })
  autoUpdater.on('update-downloaded', (info) => {
    console.info(`MicTune ${info.version} загружен и будет установлен при выходе.`)
    setUpdateStatus({
      phase: 'downloaded',
      latestVersion: info.version,
      progress: 100,
      checkedAt: new Date().toISOString(),
      error: null,
    })
    if (updateStartupTimer) clearTimeout(updateStartupTimer)
    if (updateCheckInterval) clearInterval(updateCheckInterval)
    updateStartupTimer = null
    updateCheckInterval = null
  })
  autoUpdater.on('error', (error) => {
    console.warn('Не удалось проверить обновления MicTune:', error?.message ?? String(error))
    setUpdateStatus({
      phase: 'error',
      progress: null,
      checkedAt: new Date().toISOString(),
      error: formatUpdaterError(error),
    })
  })

  updateStartupTimer = setTimeout(() => { void refreshAppStatus(false) }, 8_000)
  updateStartupTimer.unref?.()
  updateCheckInterval = setInterval(() => { void refreshAppStatus(true) }, 6 * 60 * 60 * 1_000)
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
        { label: 'Мини-режим поверх игры', click: showMiniMode },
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
    minWidth: 880,
    minHeight: 660,
    show: false,
    backgroundColor: '#0d1319',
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

  const currentMainWindow = mainWindow
  currentMainWindow.once('ready-to-show', () => {
    if (isQuitting || currentMainWindow.isDestroyed()) return
    currentMainWindow.setSkipTaskbar(false)
    currentMainWindow.show()
  })
  currentMainWindow.on('close', (event) => handleMainWindowClose(currentMainWindow, event))
  currentMainWindow.on('closed', () => {
    if (mainWindow === currentMainWindow) mainWindow = null
  })

  const devUrl = process.env.VITE_DEV_SERVER_URL
  if (devUrl) {
    currentMainWindow.loadURL(devUrl)
  } else {
    currentMainWindow.loadFile(path.join(__dirname, '..', 'dist', 'index.html'))
  }

  return currentMainWindow
}

function createMiniWindow() {
  if (miniWindow && !miniWindow.isDestroyed()) {
    miniWindow.showInactive()
    miniWindow.setAlwaysOnTop(true, 'floating')
    return miniWindow
  }

  const width = 360
  const height = 158
  const margin = 18
  const { x: workX, y: workY, width: workWidth } = screen.getPrimaryDisplay().workArea
  const x = Math.max(workX, workX + workWidth - width - margin)
  const y = workY + margin
  miniWindow = new BrowserWindow({
    x,
    y,
    width,
    height,
    show: false,
    frame: false,
    resizable: false,
    minimizable: false,
    maximizable: false,
    fullscreenable: false,
    skipTaskbar: true,
    alwaysOnTop: true,
    backgroundColor: '#171a15',
    title: 'MicTune — Мини-режим',
    autoHideMenuBar: true,
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      backgroundThrottling: false,
    },
  })

  const currentMiniWindow = miniWindow
  currentMiniWindow.setAlwaysOnTop(true, 'floating')
  if (process.platform === 'darwin') {
    currentMiniWindow.setVisibleOnAllWorkspaces(true, { visibleOnFullScreen: true })
  }
  currentMiniWindow.once('ready-to-show', () => {
    if (isQuitting || currentMiniWindow.isDestroyed()) return
    currentMiniWindow.setAlwaysOnTop(true, 'floating')
    currentMiniWindow.showInactive()
  })
  currentMiniWindow.webContents.once('did-finish-load', () => {
    if (!currentMiniWindow.isDestroyed()) {
      currentMiniWindow.webContents.send('mictuner:mini:state:changed', miniOverlayState)
    }
  })
  currentMiniWindow.on('closed', () => {
    if (miniWindow === currentMiniWindow) miniWindow = null
    if (!isQuitting) showMainWindow()
  })

  const devUrl = process.env.VITE_DEV_SERVER_URL
  if (devUrl) {
    const miniUrl = new URL(devUrl)
    miniUrl.searchParams.set('mini', '1')
    currentMiniWindow.loadURL(miniUrl.toString())
  } else {
    currentMiniWindow.loadFile(path.join(__dirname, '..', 'dist', 'index.html'), { query: { mini: '1' } })
  }

  return currentMiniWindow
}

function showMiniMode() {
  if (!mainWindow || mainWindow.isDestroyed()) createWindow()
  const window = createMiniWindow()
  if (mainWindow && !mainWindow.isDestroyed()) {
    if (!hideToTray(mainWindow)) mainWindow.hide()
  }
  return window
}

function restoreMainWindowFromMiniMode() {
  if (miniWindow && !miniWindow.isDestroyed()) miniWindow.close()
  showMainWindow()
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

  ipcMain.handle('mictuner:status:get', () => getAppStatus())
  ipcMain.handle('mictuner:status:refresh', () => refreshAppStatus(true))
  ipcMain.handle('mictuner:releases:open', () => shell.openExternal(RELEASES_PAGE_URL))
  ipcMain.handle('mictuner:update:install', () => {
    if (!app.isPackaged || updateStatus.phase !== 'downloaded') {
      throw new Error('No downloaded application update is ready to install')
    }
    isQuitting = true
    autoUpdater.quitAndInstall(false, true)
  })
  ipcMain.handle('mictuner:windows:open-sound-settings', () => {
    if (process.platform !== 'win32') throw new Error('Windows sound settings are only available on Windows')
    return shell.openExternal('ms-settings:sound')
  })
  ipcMain.handle('mictuner:macos:open-blackhole-website', () => {
    if (process.platform !== 'darwin') throw new Error('BlackHole setup guidance is only available on macOS')
    return shell.openExternal(BLACKHOLE_WEBSITE_URL)
  })
  ipcMain.handle('mictuner:discord:setup-audio', () => setupLinuxDiscordAudio())
  ipcMain.handle('mictuner:mini:open', (event) => {
    if (event.sender !== mainWindow?.webContents) return false
    showMiniMode()
    return true
  })
  ipcMain.handle('mictuner:mini:restore-main', (event) => {
    if (event.sender !== miniWindow?.webContents) return false
    restoreMainWindowFromMiniMode()
    return true
  })
  ipcMain.handle('mictuner:mini:close', (event) => {
    if (event.sender !== miniWindow?.webContents) return false
    restoreMainWindowFromMiniMode()
    return true
  })
  ipcMain.handle('mictuner:mini:state:get', (event) => {
    if (event.sender !== miniWindow?.webContents) return EMPTY_MINI_OVERLAY_STATE
    return { ...miniOverlayState }
  })
  ipcMain.on('mictuner:mini:state:publish', (event, state) => {
    if (event.sender !== mainWindow?.webContents) return
    miniOverlayState = normalizeMiniOverlayState(state)
    if (miniWindow && !miniWindow.isDestroyed()) {
      miniWindow.webContents.send('mictuner:mini:state:changed', miniOverlayState)
    }
  })
  ipcMain.on('mictuner:mini:command', (event, command) => {
    if (event.sender !== miniWindow?.webContents || !isMiniOverlayCommand(command)) return
    if (mainWindow && !mainWindow.isDestroyed()) {
      mainWindow.webContents.send('mictuner:mini:command:deliver', command)
    }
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
  void refreshRepositoryStatus()

  app.on('activate', showMainWindow)
  app.on('before-quit', () => {
    isQuitting = true
    disposeLinuxDiscordAudio()
    if (tray) {
      tray.destroy()
      tray = null
    }
  })
})

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit()
})
