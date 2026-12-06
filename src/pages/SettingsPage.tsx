import { AlertCircle, AudioLines, Check, Headphones, Info, Palette, RefreshCw, Volume2 } from 'lucide-react'
import type { AudioInputDevice, AudioOutputDevice } from '../audio/types'
import Dropdown, { type DropdownOption } from '../components/Dropdown'
import { APP_THEMES, type AppTheme } from '../theme'

interface SettingsPageProps {
  devices: AudioInputDevice[]
  outputDevices: AudioOutputDevice[]
  selectedDeviceId: string
  selectedOutputDeviceId: string
  connected: boolean
  activeDeviceName: string
  theme: AppTheme
  onThemeChange: (theme: AppTheme) => void
  onSelectDevice: (deviceId: string) => void
  onSelectOutputDevice: (deviceId: string) => void
  onRefresh: () => void
}

const platformName = () => {
  const platform = window.mictuner?.platform
  if (platform === 'darwin') return 'macOS'
  if (platform === 'win32') return 'Windows'
  if (platform === 'linux') return 'Linux'
  return 'Предварительный просмотр'
}

export default function SettingsPage({ devices, outputDevices, selectedDeviceId, selectedOutputDeviceId, connected, activeDeviceName, theme, onThemeChange, onSelectDevice, onSelectOutputDevice, onRefresh }: SettingsPageProps) {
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
            <div><strong>Передача в Discord и другие приложения</strong><span>Установите виртуальный аудиокабель, выберите его здесь, включите «Прослушивание» в студии, а в Discord выберите кабель как микрофон. Если кабеля нет в списке, подключите микрофон и обновите устройства.</span></div>
          </div>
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
