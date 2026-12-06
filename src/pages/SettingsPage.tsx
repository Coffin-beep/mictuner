import { AlertCircle, AudioLines, Check, ChevronDown, Headphones, Info, Palette, RefreshCw } from 'lucide-react'
import type { AudioInputDevice } from '../audio/types'
import { APP_THEMES, type AppTheme } from '../theme'

interface SettingsPageProps {
  devices: AudioInputDevice[]
  selectedDeviceId: string
  connected: boolean
  activeDeviceName: string
  theme: AppTheme
  onThemeChange: (theme: AppTheme) => void
  onSelectDevice: (deviceId: string) => void
  onRefresh: () => void
}

const platformName = () => {
  const platform = window.mictuner?.platform
  if (platform === 'darwin') return 'macOS'
  if (platform === 'win32') return 'Windows'
  if (platform === 'linux') return 'Linux'
  return 'Предварительный просмотр'
}

export default function SettingsPage({ devices, selectedDeviceId, connected, activeDeviceName, theme, onThemeChange, onSelectDevice, onRefresh }: SettingsPageProps) {
  return (
    <div className="page-shell subpage">
      <div className="page-heading">
        <div>
          <div className="breadcrumb">MicTune <span>/</span> Настройки</div>
          <h1>Настройки</h1>
          <p className="page-description">Устройства и поведение звуковой цепи</p>
        </div>
      </div>

      <div className="settings-layout">
        <section className="panel settings-panel">
          <div className="settings-section-head">
            <span className="settings-section-icon"><AudioLines size={17} /></span>
            <div><h2>Входное устройство</h2><p>Источник, с которого MicTune получает звук</p></div>
          </div>
          <label className="field-label" htmlFor="settings-input">Микрофон</label>
          <div className="select-wrap settings-device-select">
            <select id="settings-input" value={selectedDeviceId} onChange={(event) => onSelectDevice(event.currentTarget.value)}>
              <option value="">Системный микрофон</option>
              {devices.map((device, index) => <option key={device.deviceId || `input-${index}`} value={device.deviceId}>{device.label}</option>)}
            </select>
            <ChevronDown size={15} />
          </div>
          <div className="setting-inline-row">
            <span className={`status-dot ${connected ? 'is-on' : ''}`} />
            <span>{connected ? `Подключён: ${activeDeviceName}` : 'Подключение запрашивается при запуске студии'}</span>
          </div>
          <button className="button button-secondary refresh-button" onClick={onRefresh}><RefreshCw size={15} /> Обновить список устройств</button>
        </section>

        <section className="panel settings-panel">
          <div className="settings-section-head">
            <span className="settings-section-icon"><Headphones size={17} /></span>
            <div><h2>Мониторинг</h2><p>Прослушивание обработанного сигнала</p></div>
          </div>
          <div className="settings-note positive-note">
            <span className="note-icon"><Check size={15} /></span>
            <div><strong>Без автоматической коррекции</strong><span>Системные эхоподавление и автоусиление выключены во входном потоке</span></div>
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

        <section className="panel settings-panel app-about-panel">
          <div className="settings-section-head">
            <span className="settings-section-icon"><Info size={17} /></span>
            <div><h2>О приложении</h2><p>MicTune — настольная студия для настройки микрофона</p></div>
          </div>
          <div className="about-table">
            <div><span>Версия</span><strong>{window.mictuner?.version ?? '0.1.0'}</strong></div>
            <div><span>Система</span><strong>{platformName()}</strong></div>
            <div><span>Обработка</span><strong>Web Audio · локально</strong></div>
          </div>
          <div className="settings-note info-note">
            <span className="note-icon"><Info size={15} /></span>
            <div><strong>Обработанный сигнал остаётся в MicTune</strong><span>Для передачи эффекта в другие приложения понадобится виртуальный аудиовход</span></div>
          </div>
        </section>
      </div>
    </div>
  )
}
