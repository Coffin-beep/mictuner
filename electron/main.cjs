const { app, BrowserWindow, ipcMain, nativeTheme, session, Menu, Tray, shell } = require('electron')
const { autoUpdater } = require('electron-updater')
const { randomUUID } = require('node:crypto')
const { execFile } = require('node:child_process')
const { promisify } = require('node:util')
const fs = require('node:fs')
const { Readable, Transform } = require('node:stream')
const { pipeline } = require('node:stream/promises')
const path = require('node:path')
const execFileAsync = promisify(execFile)
const { setupLinuxDiscordAudio: createLinuxDiscordAudio, unloadLinuxDiscordAudio } = require('./discord-audio.cjs')

let mainWindow
let tray
let isQuitting = false
let updateStartupTimer
let updateCheckInterval
let updateCheckInFlight = null
let repositoryCheckInFlight = null
let installerDownloadInFlight = null
let installerDownloadController = null
let linuxDiscordAudioModuleId = null
let repositoryCheckedAtMs = 0

const RELEASES_PAGE_URL = 'https://github.com/Coffin-beep/mictuner/releases'
const BLACKHOLE_WEBSITE_URL = 'https://existential.audio/blackhole/'
const RELEASES_API_URL = 'https://api.github.com/repos/Coffin-beep/mictuner/releases?per_page=1'
const REPOSITORY_CACHE_MS = 5 * 60 * 1000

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
let installerDownloadStatus = {
  phase: 'idle',
  progress: null,
  fileName: null,
  error: null,
}

function getAppStatus() {
  return {
    update: { ...updateStatus, currentVersion: app.getVersion() },
    repository: {
      ...repositoryStatus,
      latestRelease: repositoryStatus.latestRelease ? { ...repositoryStatus.latestRelease } : null,
    },
    installerDownload: { ...installerDownloadStatus },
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

function setInstallerDownloadStatus(nextStatus) {
  installerDownloadStatus = { ...installerDownloadStatus, ...nextStatus }
  publishAppStatus()
}

function getReleasePageUrl(tagName) {
  if (typeof tagName !== 'string' || !/^v?\d+\.\d+\.\d+$/.test(tagName)) return RELEASES_PAGE_URL
  return `https://github.com/Coffin-beep/mictuner/releases/tag/${encodeURIComponent(tagName)}`
}

function getReleaseInstallerName(tagName) {
  if (typeof tagName !== 'string' || !/^v?\d+\.\d+\.\d+$/.test(tagName)) return null
  const version = tagName.replace(/^v/, '')
  return process.platform === 'win32'
    ? `MicTune.Setup.${version}.exe`
    : process.platform === 'darwin'
      ? `MicTune-${version}-universal.dmg`
      : process.platform === 'linux'
        ? `MicTune-${version}.AppImage`
        : null
}

function getReleaseInstallerUrl(release) {
  const tagName = release?.tag_name
  const installerName = getReleaseInstallerName(tagName)
  if (!installerName || !Array.isArray(release.assets)) return null

  const asset = release.assets.find((candidate) => candidate?.name === installerName && typeof candidate.browser_download_url === 'string')
  if (!asset) return null

  try {
    const downloadUrl = new URL(asset.browser_download_url)
    const expectedPath = `/Coffin-beep/mictuner/releases/download/${tagName}/${installerName}`
    if (downloadUrl.protocol !== 'https:' || downloadUrl.hostname !== 'github.com' || downloadUrl.pathname !== expectedPath) return null
    return downloadUrl.toString()
  } catch {
    return null
  }
}

function getUniqueDownloadPath(fileName) {
  const downloadDirectory = app.getPath('downloads')
  const { name, ext } = path.parse(fileName)
  let candidate = path.join(downloadDirectory, fileName)
  let suffix = 1
  while (fs.existsSync(candidate)) {
    candidate = path.join(downloadDirectory, `${name} (${suffix})${ext}`)
    suffix += 1
  }
  return candidate
}

async function downloadLatestInstaller() {
  if (installerDownloadInFlight) return installerDownloadInFlight

  const controller = new AbortController()
  installerDownloadController = controller
  const downloadTask = (async () => {
    const release = repositoryStatus.latestRelease
    const installerUrl = release?.installerUrl
    const fileName = getReleaseInstallerName(release?.tagName)

    let partialPath = null
    try {
      if (!installerUrl || !fileName) {
        throw new Error('Прямой установщик для этой системы не найден. Откройте страницу всех релизов GitHub.')
      }

      setInstallerDownloadStatus({ phase: 'downloading', progress: 0, fileName, error: null })
      await fs.promises.mkdir(app.getPath('downloads'), { recursive: true })
      const destinationPath = getUniqueDownloadPath(fileName)
      partialPath = path.join(app.getPath('downloads'), `.${path.basename(destinationPath)}.${randomUUID()}.part`)

      const response = await fetch(installerUrl, {
        headers: {
          Accept: 'application/octet-stream',
          'User-Agent': `MicTune/${app.getVersion()}`,
        },
        signal: controller.signal,
      })
      if (!response.ok) throw new Error(`GitHub вернул HTTP ${response.status}.`)
      if (!response.body) throw new Error('GitHub не передал файл установщика.')
      const contentType = response.headers.get('content-type')?.split(';', 1)[0].trim().toLowerCase()
      if (contentType === 'text/html' || contentType === 'application/xhtml+xml') {
        throw new Error('Вместо установщика GitHub вернул веб-страницу. Откройте страницу релизов и попробуйте позже.')
      }

      const finalUrl = new URL(response.url || installerUrl)
      const isGithubHost = finalUrl.hostname === 'github.com'
        || finalUrl.hostname === 'githubusercontent.com'
        || finalUrl.hostname.endsWith('.githubusercontent.com')
      if (finalUrl.protocol !== 'https:' || !isGithubHost) {
        throw new Error('Ссылка установщика переадресовала на неизвестный сервер.')
      }

      const contentLength = Number(response.headers.get('content-length'))
      const totalBytes = Number.isFinite(contentLength) && contentLength > 0 ? contentLength : null
      setInstallerDownloadStatus({ progress: totalBytes ? 0 : null })
      let downloadedBytes = 0
      let publishedProgress = -1
      const progressTransform = new Transform({
        transform(chunk, _encoding, callback) {
          downloadedBytes += chunk.length
          if (totalBytes) {
            const progress = Math.min(99, Math.floor((downloadedBytes / totalBytes) * 100))
            if (progress !== publishedProgress) {
              publishedProgress = progress
              setInstallerDownloadStatus({ progress })
            }
          }
          callback(null, chunk)
        },
      })

      await pipeline(
        Readable.fromWeb(response.body),
        progressTransform,
        fs.createWriteStream(partialPath, { flags: 'wx' }),
      )
      if (controller.signal.aborted) throw new Error('Загрузка отменена.')

      const downloadedFile = await fs.promises.stat(partialPath)
      if (downloadedFile.size === 0 || (totalBytes && downloadedFile.size !== totalBytes)) {
        throw new Error('Загруженный файл неполный. Попробуйте ещё раз.')
      }
      if (process.platform === 'linux') await fs.promises.chmod(partialPath, 0o755)
      if (controller.signal.aborted) throw new Error('Загрузка отменена.')
      await fs.promises.rename(partialPath, destinationPath)
      partialPath = null

      setInstallerDownloadStatus({ phase: 'downloaded', progress: 100, fileName: path.basename(destinationPath), error: null })
      try { shell.showItemInFolder(destinationPath) } catch (error) {
        console.warn('Не удалось открыть папку с установщиком MicTune:', error?.message ?? String(error))
      }
      return { fileName: path.basename(destinationPath) }
    } catch (error) {
      if (partialPath) await fs.promises.rm(partialPath, { force: true }).catch(() => undefined)
      if (controller.signal.aborted) {
        setInstallerDownloadStatus({ phase: 'cancelled', progress: null, error: null })
        return { fileName: null, cancelled: true }
      }

      const message = error instanceof Error ? error.message : 'Неизвестная ошибка загрузки.'
      setInstallerDownloadStatus({ phase: 'error', progress: null, fileName: fileName ?? null, error: message })
      throw new Error(`Не удалось скачать установщик MicTune. ${message}`)
    }
  })()
  installerDownloadInFlight = downloadTask

  try {
    return await downloadTask
  } finally {
    if (installerDownloadInFlight === downloadTask) installerDownloadInFlight = null
    if (installerDownloadController === controller) installerDownloadController = null
  }
}

function cancelInstallerDownload() {
  if (!installerDownloadController || installerDownloadStatus.phase !== 'downloading') return false
  setInstallerDownloadStatus({ phase: 'cancelling' })
  installerDownloadController.abort()
  return true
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
          installerUrl: getReleaseInstallerUrl(latestRelease),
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
        error: 'Не удалось проверить обновления. Попробуйте позже.',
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
      error: 'Не удалось проверить обновления. Попробуйте позже.',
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

  ipcMain.handle('mictuner:status:get', () => getAppStatus())
  ipcMain.handle('mictuner:status:refresh', () => refreshAppStatus(true))
  ipcMain.handle('mictuner:releases:open', () => shell.openExternal(RELEASES_PAGE_URL))
  ipcMain.handle('mictuner:releases:download-installer', () => downloadLatestInstaller())
  ipcMain.handle('mictuner:releases:cancel-installer-download', () => cancelInstallerDownload())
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
