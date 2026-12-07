import { AlertCircle, AudioLines, Check, Download, ExternalLink, Headphones, Info, Palette, RefreshCw, SlidersHorizontal, Volume2, X } from 'lucide-react'
import type { AudioInputDevice, AudioOutputDevice, CaptureSettings } from '../audio/types'
import type { AppStatusSnapshot, InstallerDownloadStatus, RepositoryStatus, UpdateStatus } from '../update/types'
import { Toggle } from '../components/Controls'
import Dropdown, { type DropdownOption } from '../components/Dropdown'
import { APP_THEMES, type AppTheme } from '../theme'

interface SettingsPageProps {
  devices: AudioInputDevice[]
  outputDevices: AudioOutputDevice[]
  selectedDeviceId: string
  selectedOutputDeviceId: string
  captureSettings: CaptureSettings
  onCaptureSettingChange: <K extends keyof CaptureSettings>(key: K, value: CaptureSettings[K]) => void
  connected: boolean
  activeDeviceName: string
  theme: AppTheme
  onThemeChange: (theme: AppTheme) => void
  onSelectDevice: (deviceId: string) => void
  onSelectOutputDevice: (deviceId: string) => void
  onRefresh: () => void
  appStatus: AppStatusSnapshot
  statusRefreshing: boolean
  onRefreshStatus: () => void
  onOpenReleases: () => void
  onDownloadLatestInstaller: () => void
  onCancelInstallerDownload: () => void
  onInstallUpdate: () => void
  onOpenWindowsSoundSettings: () => void
}

const WINDOWS_SYSTEM_MIX_INPUT = /(stereo[\s_-]*mix|what\s+u\s+hear|wave[\s_-]*out[\s_-]*mix|стерео[\s_-]*микшер|стереомикшер|mixage\s+st[ée]r[ée]o)/i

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

export default function SettingsPage({ devices, outputDevices, selectedDeviceId, selectedOutputDeviceId, captureSettings, onCaptureSettingChange, connected, activeDeviceName, theme, onThemeChange, onSelectDevice, onSelectOutputDevice, onRefresh, appStatus, statusRefreshing, onRefreshStatus, onOpenReleases, onDownloadLatestInstaller, onCancelInstallerDownload, onInstallUpdate, onOpenWindowsSoundSettings }: SettingsPageProps) {
  const latestRelease = appStatus.repository.latestRelease
  const hasNewerStableRelease = Boolean(
    latestRelease
    && !latestRelease.prerelease
    && isNewerVersion(latestRelease.tagName, appStatus.update.currentVersion)
    && appStatus.repository.phase !== 'checking',
  )
  const canOfferManualUpdate = hasNewerStableRelease
    && !['checking', 'available', 'downloading', 'downloaded'].includes(appStatus.update.phase)
  const canDownloadManualUpdate = canOfferManualUpdate && Boolean(latestRelease?.installerUrl)
  const updateDownloaded = appStatus.update.phase === 'downloaded'
  const isWindows = window.mictuner?.platform === 'win32'
  const systemMixInputs = devices.filter((device) => WINDOWS_SYSTEM_MIX_INPUT.test(device.label))
  const captureProcessingActive = captureSettings.noiseSuppression || captureSettings.echoCancellation || captureSettings.autoGainControl
  const installerIsWorking = ['downloading', 'cancelling'].includes(appStatus.installerDownload.phase)
  const updateIsWorking = statusRefreshing || ['checking', 'available', 'downloading'].includes(appStatus.update.phase) || appStatus.repository.phase === 'checking' || installerIsWorking
  const hasDownloadError = appStatus.update.phase === 'error' || appStatus.installerDownload.phase === 'error'
  const updateTone = hasDownloadError ? 'is-error' : ['up-to-date', 'downloaded'].includes(appStatus.update.phase) || appStatus.installerDownload.phase === 'downloaded' ? 'is-good' : 'is-neutral'
  const updateMark = hasDownloadError
    ? <AlertCircle size={16} />
    : ['checking', 'available', 'downloading'].includes(appStatus.update.phase) || installerIsWorking
      ? <RefreshCw size={16} />
      : ['up-to-date', 'downloaded'].includes(appStatus.update.phase) || appStatus.installerDownload.phase === 'downloaded'
        ? <Check size={16} />
        : <Info size={16} />
  const repositoryTone = appStatus.repository.phase === 'error' ? 'is-error' : appStatus.repository.phase === 'available' ? 'is-good' : 'is-neutral'
  const updateCheckedAt = formatStatusDate(appStatus.update.checkedAt)
  const repositoryCheckedAt = formatStatusDate(appStatus.repository.checkedAt)
  const installerDownloadCopy: Record<InstallerDownloadStatus['phase'], { title: string; details: string }> = {
    idle: { title: '', details: '' },
    downloading: { title: 'Загрузка установщика', details: `Скачиваем ${appStatus.installerDownload.fileName ?? 'установщик'} прямо в папку «Загрузки».` },
    cancelling: { title: 'Отменяем загрузку', details: 'Останавливаем передачу и удаляем временный файл.' },
    cancelled: { title: 'Загрузка отменена', details: 'Временный файл удалён. Загрузку можно запустить снова.' },
    downloaded: { title: 'Установщик загружен', details: 'Файл сохранён в папке «Загрузки», она открыта.' },
    error: { title: 'Ошибка загрузки', details: appStatus.installerDownload.error ?? 'Попробуйте ещё раз.' },
  }
  const hasInstallerDownloadResult = appStatus.installerDownload.phase !== 'idle'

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
        <section className="panel settings-panel">
          <div className="settings-section-head">
            <span className="settings-section-icon"><AudioLines size={17} /></span>
            <div><h2>Входное устройство</h2><p>Источник, с которого MicTune получает звук</p></div>
          </div>
          <label className="field-label" htmlFor="settings-input">Микрофон</label>
          <Dropdown
            id="settings-input"
            className="settings-device-select"
            value={selectedDeviceId}
            ariaLabel="Микрофон"
            onChange={onSelectDevice}
            options={[
              { value: '', label: 'Системный микрофон', description: 'Устройство ввода по умолчанию' },
              ...devices.filter((device) => device.deviceId).map((device): DropdownOption => ({
                value: device.deviceId,
                label: device.label,
                description: 'Доступное устройство ввода',
              })),
            ]}
          />
          <div className="setting-inline-row">
            <span className={`status-dot ${connected ? 'is-on' : ''}`} />
            <span>{connected ? `Подключён: ${activeDeviceName}` : 'Подключение запрашивается при запуске студии'}</span>
          </div>
          <button className="button button-secondary refresh-button" onClick={onRefresh}><RefreshCw size={15} /> Обновить список устройств</button>
        </section>

        <section className="panel settings-panel">
          <div className="settings-section-head">
            <span className="settings-section-icon"><Volume2 size={17} /></span>
            <div><h2>Выходное устройство</h2><p>Куда направлять обработанный голос</p></div>
          </div>
          <Dropdown
            className="settings-device-select"
            value={selectedOutputDeviceId}
            ariaLabel="Устройство вывода обработанного звука"
            onChange={onSelectOutputDevice}
            options={[
              { value: '', label: 'Системный выход', description: 'Обычные динамики или наушники' },
              ...outputDevices.map((device): DropdownOption => ({
                value: device.deviceId,
                label: device.label,
                description: 'Можно выбрать виртуальный аудиокабель',
              })),
            ]}
          />
          <div className="settings-note info-note">
            <span className="note-icon"><Info size={15} /></span>
            <div><strong>Передача в Discord и другие приложения</strong><span>{isWindows ? 'В Windows сначала попробуйте Stereo Mix в инструкции ниже. Если его нет или нужен отдельный аудиоканал, потребуется виртуальный аудиодрайвер.' : 'Установите виртуальный аудиокабель, выберите его здесь, включите «Прослушивание» в студии, а в Discord выберите кабель как микрофон. Если кабеля нет в списке, подключите микрофон и обновите устройства.'}</span></div>
          </div>
        </section>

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

        {isWindows && (
          <section className="panel settings-panel windows-loopback-panel">
            <div className="settings-section-head">
              <span className="settings-section-icon"><Headphones size={17} /></span>
              <div><h2>Discord без отдельной программы</h2><p>Проверяем встроенный в драйвер Windows микшер записи</p></div>
            </div>
            {systemMixInputs.length > 0 ? (
              <div className="settings-note positive-note">
                <span className="note-icon"><Check size={15} /></span>
                <div>
                  <strong>Встроенный микшер найден</strong>
                  <span>Устройство ввода: {systemMixInputs.map((device) => device.label).join(', ')}</span>
                </div>
              </div>
            ) : (
              <div className="settings-note warning-note">
                <span className="note-icon"><AlertCircle size={15} /></span>
                <div>
                  <strong>Встроенный микшер не найден</strong>
                  <span>На некоторых звуковых картах есть Stereo Mix («Стерео микшер»). Он позволяет Discord захватывать воспроизводимый звук без отдельной программы.</span>
                </div>
              </div>
            )}
            <ol className="windows-loopback-steps">
              {systemMixInputs.length > 0 ? (
                <>
                  <li>В MicTune включите «Прослушивание» и направьте звук на выход, связанный с этим микшером.</li>
                  <li>В Discord откройте «Голос и видео» и выберите найденный микшер как устройство ввода.</li>
                </>
              ) : (
                <>
                  <li>Откройте параметры звука Windows и перейдите в «Дополнительные параметры звука» → «Запись».</li>
                  <li>В контекстном меню списка включите показ отключённых устройств, затем включите Stereo Mix, если он есть.</li>
                  <li>Вернитесь сюда и нажмите «Обновить список устройств» в секции входа.</li>
                </>
              )}
            </ol>
            <p className="windows-loopback-caution">Stereo Mix захватывает весь звук с выбранного выхода Windows, включая уведомления и звук собеседника. Чтобы не отправлять его обратно в Discord, выберите для воспроизведения Discord отдельное устройство; наушники предотвращают только акустическое эхо.</p>
            <button type="button" className="button button-secondary windows-sound-settings-button" onClick={onOpenWindowsSoundSettings}>
              <ExternalLink size={14} /> Открыть параметры звука Windows
            </button>
            <p className="windows-loopback-footnote">Stereo Mix зависит от драйвера звуковой карты и есть не на каждом компьютере. Если его нет, для отдельного виртуального микрофона потребуется подписанный Windows-драйвер.</p>
          </section>
        )}

        <section className="panel settings-panel">
          <div className="settings-section-head">
            <span className="settings-section-icon"><Headphones size={17} /></span>
            <div><h2>Мониторинг</h2><p>Прослушивание обработанного сигнала</p></div>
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
                <strong>{hasInstallerDownloadResult ? installerDownloadCopy[appStatus.installerDownload.phase].title : updateTitle(appStatus.update)}</strong>
                <p>{hasInstallerDownloadResult ? installerDownloadCopy[appStatus.installerDownload.phase].details : updateDetails(appStatus.update)}</p>
                {appStatus.update.phase === 'downloading' && appStatus.update.progress !== null && (
                  <div className="update-progress" role="progressbar" aria-label="Загрузка обновления" aria-valuemin={0} aria-valuemax={100} aria-valuenow={appStatus.update.progress}>
                    <span style={{ width: `${appStatus.update.progress}%` }} />
                  </div>
                )}
                {installerIsWorking && (
                  <div
                    className="update-progress manual-installer-progress"
                    role="progressbar"
                    aria-label={appStatus.installerDownload.phase === 'cancelling' ? 'Отмена загрузки установщика' : 'Загрузка установщика вручную'}
                    aria-valuemin={0}
                    aria-valuemax={100}
                    aria-valuenow={appStatus.installerDownload.progress ?? undefined}
                  >
                    <span
                      className={appStatus.installerDownload.progress === null ? 'is-indeterminate' : ''}
                      style={appStatus.installerDownload.progress === null ? undefined : { width: `${appStatus.installerDownload.progress}%` }}
                    />
                  </div>
                )}
                {installerIsWorking && (
                  <small role="status">
                    {appStatus.installerDownload.phase === 'cancelling'
                      ? 'Отменяем загрузку…'
                      : appStatus.installerDownload.progress === null
                        ? 'Скачиваем установщик…'
                        : `Загружено ${appStatus.installerDownload.progress}%`}
                  </small>
                )}
                {appStatus.installerDownload.phase === 'downloaded' && <small>Файл: {appStatus.installerDownload.fileName}</small>}
                {installerIsWorking && (
                  <button
                    type="button"
                    className="installer-download-cancel"
                    onClick={onCancelInstallerDownload}
                    disabled={appStatus.installerDownload.phase === 'cancelling'}
                  >
                    <X size={12} /> {appStatus.installerDownload.phase === 'cancelling' ? 'Отмена…' : 'Отменить загрузку'}
                  </button>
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
            {canDownloadManualUpdate && (
              <button
                type="button"
                className="button button-primary app-update-action"
                onClick={onDownloadLatestInstaller}
                disabled={!window.mictuner || installerIsWorking}
                aria-busy={installerIsWorking}
              >
                {installerIsWorking
                  ? <RefreshCw size={14} className="is-spinning" />
                  : <Download size={14} />}
                {appStatus.installerDownload.phase === 'cancelling'
                  ? 'Отмена…'
                  : appStatus.installerDownload.phase === 'downloading'
                    ? `Скачивание${appStatus.installerDownload.progress === null ? '…' : ` · ${appStatus.installerDownload.progress}%`}`
                    : appStatus.installerDownload.phase === 'error'
                      ? `Повторить загрузку · ${latestRelease?.tagName}`
                      : appStatus.installerDownload.phase === 'downloaded' || appStatus.installerDownload.phase === 'cancelled'
                        ? `Скачать ещё раз · ${latestRelease?.tagName}`
                        : `Обновить приложение · ${latestRelease?.tagName}`}
              </button>
            )}
            <button type="button" className="button button-secondary" onClick={onOpenReleases} disabled={!window.mictuner}>
              <ExternalLink size={14} /> Все релизы на GitHub
            </button>
          </div>
          <p className="app-status-footnote">
            {updateDownloaded
              ? 'Обновление загружено. Кнопка закроет MicTune и запустит установку.'
              : appStatus.installerDownload.phase === 'downloading'
                ? 'Установщик скачивается прямо в папку «Загрузки» — браузер не открывается. Загрузку можно отменить.'
                : appStatus.installerDownload.phase === 'cancelling'
                  ? 'Останавливаем загрузку и удаляем временный файл…'
                  : appStatus.installerDownload.phase === 'cancelled'
                    ? 'Загрузка отменена; временный файл удалён. Можно попробовать ещё раз.'
                    : appStatus.installerDownload.phase === 'downloaded'
                      ? 'Установщик сохранён в папке «Загрузки» и выделен в Проводнике/Finder. Запустите его, чтобы обновить приложение.'
                      : appStatus.installerDownload.phase === 'error'
                        ? `Ошибка загрузки: ${appStatus.installerDownload.error ?? 'попробуйте ещё раз.'}`
                        : canOfferManualUpdate
                          ? latestRelease?.installerUrl
                            ? 'Установщик будет загружен приложением в папку «Загрузки»; после загрузки запустите его.'
                            : 'Прямой установщик для этой системы не найден. Используйте кнопку страницы релизов GitHub.'
                          : 'Если сеть недоступна, MicTune покажет предыдущий статус после следующей успешной проверки.'}
          </p>
        </section>

        <section className="panel settings-panel app-about-panel">
          <div className="settings-section-head">
            <span className="settings-section-icon"><Info size={17} /></span>
            <div><h2>О приложении</h2><p>MicTune — настольная студия для настройки микрофона</p></div>
          </div>
          <div className="about-table">
            <div><span>Версия</span><strong>{window.mictuner?.version ?? '1.0.0'}</strong></div>
            <div><span>Система</span><strong>{platformName()}</strong></div>
            <div><span>Обработка</span><strong>Web Audio · локально</strong></div>
          </div>
          <div className="settings-note info-note">
            <span className="note-icon"><Info size={15} /></span>
            <div><strong>Выход MicTune можно направить в другие приложения</strong><span>Discord и похожие приложения принимают звук через виртуальное аудиоустройство, которое нужно установить отдельно</span></div>
          </div>
        </section>
      </div>
    </div>
  )
}
