import { useState, type CSSProperties, type KeyboardEvent as ReactKeyboardEvent } from 'react'
import { AlertCircle, Check, ExternalLink, Headphones, Info, Keyboard, Palette, RefreshCw, RotateCcw, SlidersHorizontal, X } from 'lucide-react'
import type { AudioInputDevice, AudioOutputDevice, CaptureSettings } from '../audio/types'
import { areHotkeysEqual, formatHotkey, HOTKEY_ACTIONS, normalizeHotkeyMap, shortcutFromKeyboardEvent, type HotkeyAction, type HotkeyMap } from '../hotkeys.mjs'
import type { AppStatusSnapshot, RepositoryStatus, UpdateStatus } from '../update/types'
import { RangeControl, Toggle } from '../components/Controls'
import DiscordSetupGuide, { type LinuxDiscordRouteState } from '../components/DiscordSetupGuide'
import { APP_THEMES, type AppTheme } from '../theme'

interface SettingsPageProps {
  devices: AudioInputDevice[]
  outputDevices: AudioOutputDevice[]
  selectedDeviceId: string
  selectedOutputDeviceId: string
  selectedMonitorDeviceId: string
  monitorSharesOutputRoute: boolean
  captureSettings: CaptureSettings
  onCaptureSettingChange: <K extends keyof CaptureSettings>(key: K, value: CaptureSettings[K]) => void
  connected: boolean
  connecting: boolean
  outputEnabled: boolean
  onOutputEnabledChange: (enabled: boolean) => void
  monitoring: boolean
  monitorVolume: number
  onMonitorVolumeChange: (volume: number) => void
  activeDeviceName: string
  linuxDiscordRoute: LinuxDiscordRouteState
  theme: AppTheme
  onThemeChange: (theme: AppTheme) => void
  hotkeys: HotkeyMap
  onHotkeysChange: (hotkeys: HotkeyMap) => void
  onSelectDevice: (deviceId: string) => void
  onSelectOutputDevice: (deviceId: string) => void
  onSelectMonitorDevice: (deviceId: string) => void
  onRefresh: () => void
  onConnectMicrophone: () => void
  onMonitoringChange: (enabled: boolean) => void
  onPrepareLinuxRoute: () => void
  appStatus: AppStatusSnapshot
  statusRefreshing: boolean
  onRefreshStatus: () => void
  onOpenReleases: () => void
  onInstallUpdate: () => void
  onOpenWindowsSoundSettings: () => void
  onOpenBlackHoleWebsite: () => void
}

const platformName = () => {
  const platform = window.mictuner?.platform
  if (platform === 'darwin') return 'macOS'
  if (platform === 'win32') return 'Windows'
  if (platform === 'linux') return 'Linux'
  return 'Предварительный просмотр'
}

function formatStatusDate(value: string | null) {
  if (!value) return null
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return null
  return new Intl.DateTimeFormat('ru-RU', { dateStyle: 'medium', timeStyle: 'short' }).format(date)
}

function parseStableVersion(value: string) {
  const match = value.trim().replace(/^v/i, '').match(/^(\d+)\.(\d+)\.(\d+)(?:\+[0-9A-Za-z.-]+)?$/)
  return match ? match.slice(1).map(Number) : null
}

function isNewerVersion(candidate: string, current: string) {
  const candidateParts = parseStableVersion(candidate)
  const currentParts = parseStableVersion(current)
  if (!candidateParts || !currentParts) return false

  for (let index = 0; index < 3; index += 1) {
    const difference = (candidateParts[index] ?? 0) - (currentParts[index] ?? 0)
    if (difference !== 0) return difference > 0
  }
  return false
}

function updateTitle(status: UpdateStatus) {
  switch (status.phase) {
    case 'idle': return 'Ожидает проверки'
    case 'checking': return 'Проверяем обновления…'
    case 'up-to-date': return 'Установлена последняя версия'
    case 'available': return `Доступна версия ${status.latestVersion ?? ''}`.trim()
    case 'downloading': return `Загрузка обновления${status.progress === null ? '…' : ` · ${status.progress}%`}`
    case 'downloaded': return 'Обновление готово к установке'
    case 'no-release': return 'Пока нет релизов для обновления'
    case 'not-installed': return 'Только в установленной версии'
    case 'error': return 'Не удалось проверить обновления'
  }
}

function updateDetails(status: UpdateStatus) {
  switch (status.phase) {
    case 'idle': return 'MicTune проверит обновления автоматически.'
    case 'checking': return 'Проверяем наличие новой версии в GitHub Releases.'
    case 'up-to-date': return status.latestVersion ? `Текущая версия: ${status.currentVersion} · Последняя: ${status.latestVersion}` : `Текущая версия: ${status.currentVersion}`
    case 'available': return 'Новая версия загружается в фоне.'
    case 'downloading': return 'Загрузка идёт в фоне; обновление установится после закрытия MicTune.'
    case 'downloaded': return `Закройте MicTune, чтобы установить ${status.latestVersion ?? 'обновление'}.`
    case 'no-release': return 'В репозитории пока нет опубликованной версии для автообновления.'
    case 'not-installed': return 'Статус автообновления доступен в установленной настольной версии.'
    case 'error': return status.error ?? 'Проверьте подключение к интернету и попробуйте ещё раз.'
  }
}

function repositoryTitle(status: RepositoryStatus) {
  switch (status.phase) {
    case 'checking': return 'Проверяем GitHub…'
    case 'available': return status.latestRelease ? `Последний релиз: ${status.latestRelease.tagName}` : 'Релизы найдены'
    case 'none': return 'Опубликованных релизов пока нет'
    case 'error': return 'Статус GitHub недоступен'
  }
}

function repositoryDetails(status: RepositoryStatus) {
  if (status.phase === 'available' && status.latestRelease) {
    const publishedAt = formatStatusDate(status.latestRelease.publishedAt)
    const releaseKind = status.latestRelease.prerelease ? 'Предварительный релиз' : 'Стабильный релиз'
    return [releaseKind, publishedAt].filter(Boolean).join(' · ')
  }
  if (status.phase === 'none') return 'Проверка завершена: в репозитории ещё не опубликовано ни одного релиза.'
  if (status.phase === 'error') {
    const lastKnown = status.latestRelease ? ` Последний известный релиз: ${status.latestRelease.tagName}.` : ''
    return `${status.error ?? 'Проверьте подключение к интернету и повторите проверку.'}${lastKnown}`
  }
  return 'Получаем информацию о последних опубликованных версиях.'
}

export default function SettingsPage({ devices, outputDevices, selectedDeviceId, selectedOutputDeviceId, selectedMonitorDeviceId, monitorSharesOutputRoute, captureSettings, onCaptureSettingChange, connected, connecting, outputEnabled, onOutputEnabledChange, monitoring, monitorVolume, onMonitorVolumeChange, activeDeviceName, linuxDiscordRoute, theme, onThemeChange, hotkeys, onHotkeysChange, onSelectDevice, onSelectOutputDevice, onSelectMonitorDevice, onRefresh, onConnectMicrophone, onMonitoringChange, onPrepareLinuxRoute, appStatus, statusRefreshing, onRefreshStatus, onOpenReleases, onInstallUpdate, onOpenWindowsSoundSettings, onOpenBlackHoleWebsite }: SettingsPageProps) {
  const [capturingHotkey, setCapturingHotkey] = useState<HotkeyAction | null>(null)
  const [hotkeyFeedback, setHotkeyFeedback] = useState<{ action: HotkeyAction | null; message: string; kind: 'error' | 'success' | 'info' } | null>(null)
  const latestRelease = appStatus.repository.latestRelease
  const hasNewerStableRelease = Boolean(
    latestRelease
    && !latestRelease.prerelease
    && isNewerVersion(latestRelease.tagName, appStatus.update.currentVersion)
    && appStatus.repository.phase !== 'checking',
  )
  const updateDownloaded = appStatus.update.phase === 'downloaded'
  const captureProcessingActive = captureSettings.noiseSuppression || captureSettings.echoCancellation || captureSettings.autoGainControl
  const updateIsWorking = statusRefreshing || ['checking', 'available', 'downloading'].includes(appStatus.update.phase) || appStatus.repository.phase === 'checking'
  const hasDownloadError = appStatus.update.phase === 'error'
  const updateTone = hasDownloadError ? 'is-error' : ['up-to-date', 'downloaded'].includes(appStatus.update.phase) ? 'is-good' : 'is-neutral'
  const updateMark = hasDownloadError
    ? <AlertCircle size={16} />
    : ['checking', 'available', 'downloading'].includes(appStatus.update.phase)
      ? <RefreshCw size={16} />
      : ['up-to-date', 'downloaded'].includes(appStatus.update.phase)
        ? <Check size={16} />
        : <Info size={16} />
  const repositoryTone = appStatus.repository.phase === 'error' ? 'is-error' : appStatus.repository.phase === 'available' ? 'is-good' : 'is-neutral'
  const updateCheckedAt = formatStatusDate(appStatus.update.checkedAt)
  const repositoryCheckedAt = formatStatusDate(appStatus.repository.checkedAt)

  const beginHotkeyCapture = (action: HotkeyAction) => {
    setCapturingHotkey(action)
    setHotkeyFeedback({ action, message: 'Нажмите сочетание с Ctrl/Cmd или Alt. Escape — отмена, Backspace — очистить.', kind: 'info' })
  }

  const cancelHotkeyCapture = (action: HotkeyAction) => {
    if (capturingHotkey !== action) return
    setCapturingHotkey(null)
    setHotkeyFeedback({ action, message: 'Назначение отменено.', kind: 'info' })
  }

  const handleHotkeyCapture = (event: ReactKeyboardEvent<HTMLButtonElement>, action: HotkeyAction) => {
    if (capturingHotkey !== action) return
    event.preventDefault()
    event.stopPropagation()

    if (event.key === 'Escape') {
      cancelHotkeyCapture(action)
      return
    }

    if ((event.code === 'Backspace' || event.code === 'Delete') && !event.ctrlKey && !event.metaKey && !event.altKey && !event.shiftKey) {
      onHotkeysChange({ ...hotkeys, [action]: null })
      setCapturingHotkey(null)
      setHotkeyFeedback({ action, message: 'Сочетание очищено.', kind: 'success' })
      return
    }

    const shortcut = shortcutFromKeyboardEvent(event.nativeEvent)
    if (!shortcut) {
      setHotkeyFeedback({ action, message: 'Добавьте Ctrl/Cmd или Alt к выбранной клавише.', kind: 'error' })
      return
    }

    const duplicate = HOTKEY_ACTIONS.find((candidate) => candidate.id !== action && areHotkeysEqual(hotkeys[candidate.id], shortcut))
    if (duplicate) {
      setHotkeyFeedback({ action, message: `Это сочетание уже назначено: «${duplicate.label}».`, kind: 'error' })
      return
    }

    onHotkeysChange({ ...hotkeys, [action]: shortcut })
    setCapturingHotkey(null)
    setHotkeyFeedback({ action, message: `Назначено: ${formatHotkey(shortcut)}.`, kind: 'success' })
  }

  const clearHotkey = (action: HotkeyAction) => {
    onHotkeysChange({ ...hotkeys, [action]: null })
    if (capturingHotkey === action) setCapturingHotkey(null)
    setHotkeyFeedback({ action, message: 'Сочетание очищено.', kind: 'success' })
  }

  const resetHotkeys = () => {
    onHotkeysChange(normalizeHotkeyMap(null))
    setCapturingHotkey(null)
    setHotkeyFeedback({ action: null, message: 'Исходные сочетания клавиш восстановлены.', kind: 'success' })
  }

  return (
    <div className="page-shell subpage">
      <div className="page-heading">
        <div>
          <div className="breadcrumb">MicTune <span>/</span> Настройки</div>
          <h1>Настройки</h1>
          <p className="page-description">Устройства ввода и вывода обработанного сигнала</p>
        </div>
      </div>

      <div className="settings-layout">
        <DiscordSetupGuide
          platform={window.mictuner?.platform}
          inputDevices={devices}
          outputDevices={outputDevices}
          selectedInputDeviceId={selectedDeviceId}
          selectedOutputDeviceId={selectedOutputDeviceId}
          selectedMonitorDeviceId={selectedMonitorDeviceId}
          monitorSharesOutputRoute={monitorSharesOutputRoute}
          connected={connected}
          connecting={connecting}
          outputEnabled={outputEnabled}
          onOutputEnabledChange={onOutputEnabledChange}
          monitoring={monitoring}
          activeDeviceName={activeDeviceName}
          linuxRoute={linuxDiscordRoute}
          onSelectInputDevice={onSelectDevice}
          onSelectOutputDevice={onSelectOutputDevice}
          onSelectMonitorDevice={onSelectMonitorDevice}
          onConnectMicrophone={onConnectMicrophone}
          onMonitoringChange={onMonitoringChange}
          onRefreshDevices={onRefresh}
          onOpenWindowsSoundSettings={onOpenWindowsSoundSettings}
          onOpenBlackHoleWebsite={onOpenBlackHoleWebsite}
          onPrepareLinuxRoute={onPrepareLinuxRoute}
        />

        <section className="panel settings-panel capture-settings-panel">
          <div className="settings-section-head">
            <span className="settings-section-icon"><SlidersHorizontal size={17} /></span>
            <div><h2>Обработка входа</h2><p>{connected ? 'Параметры применяются к подключённому микрофону' : 'Параметры сохранятся и применятся при подключении'}</p></div>
          </div>
          <div className="capture-options">
            <div className="capture-option">
              <div className="capture-option-copy"><strong>Подавление шума</strong><span>Системное снижение фонового шума; может менять тембр голоса.</span></div>
              <Toggle checked={captureSettings.noiseSuppression} onChange={(value) => onCaptureSettingChange('noiseSuppression', value)} label="Включить системное подавление шума" />
            </div>
            <div className="capture-option">
              <div className="capture-option-copy"><strong>Эхоподавление</strong><span>Полезно при выводе через динамики; для наушников обычно не требуется.</span></div>
              <Toggle checked={captureSettings.echoCancellation} onChange={(value) => onCaptureSettingChange('echoCancellation', value)} label="Включить эхоподавление" />
            </div>
            <div className="capture-option">
              <div className="capture-option-copy"><strong>Автоусиление системы</strong><span>Автоматически меняет уровень входа; отключите для ручной настройки.</span></div>
              <Toggle checked={captureSettings.autoGainControl} onChange={(value) => onCaptureSettingChange('autoGainControl', value)} label="Включить системное автоусиление" />
            </div>
          </div>
          <p className="capture-settings-footnote">Доступность зависит от микрофона и драйвера. MicTune может получить отказ, если устройство не поддерживает выбранную функцию.</p>
        </section>

        <section className="panel settings-panel">
          <div className="settings-section-head">
            <span className="settings-section-icon"><Headphones size={17} /></span>
            <div><h2>Мониторинг</h2><p>Отдельный выход настраивается в карточке маршрута выше</p></div>
          </div>
          <div className={`settings-note ${captureProcessingActive ? 'warning-note' : 'positive-note'}`}>
            <span className="note-icon">{captureProcessingActive ? <AlertCircle size={15} /> : <Check size={15} />}</span>
            <div>
              <strong>{captureProcessingActive ? 'Системная обработка включена' : 'Чистый входной сигнал'}</strong>
              <span>{captureProcessingActive ? 'Шумоподавление, эхоподавление или автоусиление могут влиять на тембр.' : 'Системные коррекции выключены — уровень и фильтры полностью контролируются в студии.'}</span>
            </div>
          </div>
          <div className="settings-note warning-note">
            <span className="note-icon"><AlertCircle size={15} /></span>
            <div><strong>Для мониторинга используйте наушники</strong><span>Так звук из колонок не попадёт обратно в микрофон</span></div>
          </div>
          <div className="settings-monitor-volume">
            <RangeControl
              label="Громкость в наушниках"
              value={monitorVolume}
              min={0}
              max={100}
              step={1}
              format={(value) => `${value}%`}
              onChange={onMonitorVolumeChange}
            />
            <p className="monitor-volume-note">Регулирует громкость наушников отдельно; если они совпадают с выходом приложения, уровень общего устройства тоже изменится.</p>
          </div>
        </section>

        <section className="panel settings-panel theme-settings-panel">
          <div className="settings-section-head">
            <span className="settings-section-icon"><Palette size={17} /></span>
            <div><h2>Оформление</h2><p>Выберите атмосферу рабочей студии</p></div>
          </div>
          <div className="theme-choice-grid">
            {APP_THEMES.map((option) => (
              <button
                type="button"
                key={option.id}
                className={`theme-choice ${theme === option.id ? 'is-selected' : ''}`}
                onClick={() => onThemeChange(option.id)}
                aria-pressed={theme === option.id}
              >
                <span className="theme-preview" data-preview-theme={option.id} aria-hidden="true">
                  <span className="theme-preview-sidebar"><i /></span>
                  <span className="theme-preview-content"><i /><i /><b /></span>
                  <span className="theme-preview-glow" />
                </span>
                <span className="theme-choice-copy"><strong>{option.name}</strong><span>{option.description}</span></span>
                {theme === option.id && <span className="theme-selected-mark"><Check size={13} /></span>}
              </button>
            ))}
          </div>
        </section>

        <section className="panel settings-panel hotkey-settings-panel">
          <div className="settings-section-head hotkey-section-head">
            <span className="settings-section-icon"><Keyboard size={17} /></span>
            <div><h2>Горячие клавиши</h2><p>Нажмите на назначение, затем — нужные клавиши</p></div>
            <button type="button" className="hotkey-reset-button" onClick={resetHotkeys}><RotateCcw size={13} />Сбросить</button>
          </div>
          <div className="hotkey-list">
            {HOTKEY_ACTIONS.map((action, index) => {
              const isCapturing = capturingHotkey === action.id
              const feedback = hotkeyFeedback?.action === action.id ? hotkeyFeedback : null
              return (
                <div className="hotkey-row" key={action.id} style={{ '--hotkey-delay': `${index * 28}ms` } as CSSProperties}>
                  <div className="hotkey-row-copy">
                    <strong>{action.label}</strong>
                    <span>{action.description}</span>
                    {feedback && <small className={`hotkey-feedback is-${feedback.kind}`} role="status">{feedback.message}</small>}
                  </div>
                  <button
                    type="button"
                    className={`hotkey-binding ${isCapturing ? 'is-listening' : ''}`}
                    onClick={() => beginHotkeyCapture(action.id)}
                    onKeyDown={(event) => handleHotkeyCapture(event, action.id)}
                    onBlur={() => cancelHotkeyCapture(action.id)}
                    data-hotkey-capture={isCapturing ? 'true' : undefined}
                    aria-pressed={isCapturing}
                    aria-label={isCapturing ? `Нажмите сочетание для действия «${action.label}»` : `Назначить сочетание для действия «${action.label}»`}
                    title={isCapturing ? 'Escape — отмена; Backspace — очистить' : 'Нажмите, чтобы изменить сочетание'}
                  >
                    {isCapturing ? 'Нажмите сочетание…' : formatHotkey(hotkeys[action.id])}
                  </button>
                  <button
                    type="button"
                    className="hotkey-clear-button"
                    onClick={() => clearHotkey(action.id)}
                    disabled={!hotkeys[action.id]}
                    aria-label={`Очистить сочетание для действия «${action.label}»`}
                    title="Очистить сочетание"
                  ><X size={14} /></button>
                </div>
              )
            })}
          </div>
          <p className="hotkey-help"><Keyboard size={14} /> Ctrl/Cmd работает как основная клавиша на Windows, Linux и macOS. Сочетания действуют при активном окне MicTune и не срабатывают во время ввода текста.</p>
          {hotkeyFeedback?.action === null && <p className={`hotkey-global-feedback is-${hotkeyFeedback.kind}`} role="status">{hotkeyFeedback.message}</p>}
        </section>

        <section className="panel settings-panel app-status-panel">
          <div className="settings-section-head">
            <span className="settings-section-icon"><RefreshCw size={17} /></span>
            <div><h2>Обновления и релизы</h2><p>Версия приложения и опубликованные сборки MicTune</p></div>
          </div>
          <div className="app-status-grid">
            <article className={`app-status-card ${updateTone}`}>
              <span className="app-status-mark">{updateMark}</span>
              <div className="app-status-copy">
                <span className="app-status-label">Статус обновления · текущая версия {appStatus.update.currentVersion}</span>
                <strong>{updateTitle(appStatus.update)}</strong>
                <p>{updateDetails(appStatus.update)}</p>
                {appStatus.update.phase === 'downloading' && appStatus.update.progress !== null && (
                  <div className="update-progress" role="progressbar" aria-label="Загрузка обновления" aria-valuemin={0} aria-valuemax={100} aria-valuenow={appStatus.update.progress}>
                    <span style={{ width: `${appStatus.update.progress}%` }} />
                  </div>
                )}
                {updateCheckedAt && <small>Проверено: {updateCheckedAt}</small>}
              </div>
            </article>
            <article className={`app-status-card ${repositoryTone}`}>
              <span className="app-status-mark">
                {appStatus.repository.phase === 'error' ? <AlertCircle size={16} /> : appStatus.repository.phase === 'checking' ? <RefreshCw size={16} className="is-spinning" /> : appStatus.repository.phase === 'available' ? <Check size={16} /> : <Info size={16} />}
              </span>
              <div className="app-status-copy">
                <span className="app-status-label">Статус репозитория GitHub</span>
                <strong>{repositoryTitle(appStatus.repository)}</strong>
                <p>{repositoryDetails(appStatus.repository)}</p>
                {repositoryCheckedAt && <small>Проверено: {repositoryCheckedAt}</small>}
              </div>
            </article>
          </div>
          <div className="app-status-actions">
            <button type="button" className="button button-secondary" onClick={onRefreshStatus} disabled={updateIsWorking || !window.mictuner}>
              <RefreshCw size={14} className={updateIsWorking ? 'is-spinning' : ''} />
              {statusRefreshing ? 'Проверяем…' : 'Проверить сейчас'}
            </button>
            {updateDownloaded && (
              <button type="button" className="button button-primary app-update-action" onClick={onInstallUpdate} disabled={!window.mictuner}>
                <RefreshCw size={14} /> Перезапустить и обновить
              </button>
            )}
            <button type="button" className="button button-secondary" onClick={onOpenReleases} disabled={!window.mictuner}>
              <ExternalLink size={14} /> Все релизы на GitHub
            </button>
          </div>
          <p className="app-status-footnote">
            {updateDownloaded
              ? 'Обновление загрузилось в фоне. Перезапустите MicTune сейчас или закройте приложение позже — установка начнётся автоматически.'
              : appStatus.update.phase === 'downloading'
                ? 'Новая версия скачивается автоматически в фоне. Ничего запускать вручную не нужно.'
                : hasNewerStableRelease && ['idle', 'error'].includes(appStatus.update.phase)
                  ? 'Найдена новая версия. MicTune попробует загрузить её автоматически; после загрузки останется только перезапустить приложение.'
                  : 'В установленной версии MicTune проверяет и загружает обновления в фоне; запускать скачанный Setup вручную не нужно.'}
          </p>
        </section>

        <section className="panel settings-panel app-about-panel">
          <div className="settings-section-head">
            <span className="settings-section-icon"><Info size={17} /></span>
            <div><h2>О приложении</h2><p>MicTune — настольная студия для настройки микрофона</p></div>
          </div>
          <div className="about-table">
            <div><span>Версия</span><strong>{window.mictuner?.version ?? '1.8.10'}</strong></div>
            <div><span>Система</span><strong>{platformName()}</strong></div>
            <div><span>Обработка</span><strong>Web Audio · локально</strong></div>
          </div>
          <div className="settings-note info-note">
            <span className="note-icon"><Info size={15} /></span>
            <div><strong>Виртуальный выход — выше</strong><span>Windows: установите VB-CABLE, выберите CABLE Input как выход MicTune и CABLE Output как микрофон приложения. Linux: маршрут создаётся через PipeWire. Для macOS нужен Loopback-вход.</span></div>
          </div>
        </section>
      </div>
    </div>
  )
}
