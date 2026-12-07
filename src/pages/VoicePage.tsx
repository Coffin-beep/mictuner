import { Activity, ArrowRight, AudioLines, Bot, Check, Headphones, Mic2, Radio, SlidersHorizontal, WandSparkles, Waves } from 'lucide-react'
import type { CSSProperties } from 'react'
import type { AudioMeterSnapshot, VoiceEffectMode, VoiceSettings } from '../audio/types'
import { formatDb, RangeControl } from '../components/Controls'

interface VoicePageProps {
  settings: VoiceSettings
  onSettingsChange: (next: VoiceSettings) => void
  onSettingChange: <K extends keyof VoiceSettings>(key: K, value: VoiceSettings[K]) => void
  connected: boolean
  monitoring: boolean
  onMonitoringChange: (enabled: boolean) => void
  snapshot: AudioMeterSnapshot
  processingBypassed: boolean
  onOpenStudio: () => void
}

const voiceModes: {
  id: VoiceEffectMode
  title: string
  description: string
  detail: string
  icon: typeof AudioLines
}[] = [
  {
    id: 'natural',
    title: 'Чистый голос',
    description: 'Натуральный тембр без изменения голоса',
    detail: 'NATURAL',
    icon: AudioLines,
  },
  {
    id: 'robot',
    title: 'Робот',
    description: 'Кольцевая модуляция для механического звучания',
    detail: 'SYNTH VOICE',
    icon: Bot,
  },
  {
    id: 'radio',
    title: 'Рация',
    description: 'Узкая полоса частот и лёгкая сатурация',
    detail: 'RADIO BAND',
    icon: Radio,
  },
]

const meterBars = [18, 32, 48, 24, 67, 38, 78, 44, 61, 30, 84, 47, 70, 34, 57, 28, 72, 40, 60, 26, 46]

export default function VoicePage({
  settings,
  onSettingsChange,
  onSettingChange,
  connected,
  monitoring,
  onMonitoringChange,
  snapshot,
  processingBypassed,
  onOpenStudio,
}: VoicePageProps) {
  const selectedMode = voiceModes.find((mode) => mode.id === settings.mode) ?? voiceModes[0]
  const SelectedIcon = selectedMode.icon
  const visualizerStyle = (height: number, index: number) => ({
    '--bar-height': `${height}%`,
    '--bar-delay': `${index * -73}ms`,
  }) as CSSProperties

  return (
    <div className="page-shell subpage voice-page">
      <div className="page-heading">
        <div>
          <div className="breadcrumb">Рабочее место <span>/</span> Голоса</div>
          <h1>Голоса и эффекты</h1>
          <p className="page-description">Создайте характер звучания для стрима, звонка или игры</p>
        </div>
        <div className={`voice-connection-chip ${connected ? 'is-connected' : ''}`}>
          <span />{connected ? 'Микрофон активен' : 'Микрофон отключён'}
        </div>
      </div>

      <section className={`voice-hero panel voice-mode-${settings.mode} ${connected ? 'is-live' : ''}`}>
        <div className="voice-hero-copy">
          <div className="voice-eyebrow"><span className="voice-eyebrow-mark"><WandSparkles size={13} /></span> MIC TUNE · VOICE LAB</div>
          <h2>{selectedMode.title}</h2>
          <p>{selectedMode.description}. Изменения звучат сразу в мониторинге и тестовой записи.</p>
          <div className="voice-readouts">
            <span className="voice-readout"><span className="voice-readout-label">ВХОД</span><strong>{connected ? formatDb(snapshot.inputDb) : 'Ожидание'}</strong></span>
            <span className="voice-readout-divider" />
            <span className="voice-readout"><span className="voice-readout-label">ВЫХОД</span><strong>{connected ? formatDb(snapshot.outputDb) : '−∞ dB'}</strong></span>
          </div>
          <div className="voice-hero-actions">
            {connected ? (
              <button type="button" className={`button ${monitoring ? 'button-primary' : 'button-secondary'} voice-monitor-button`} onClick={() => onMonitoringChange(!monitoring)}>
                <Headphones size={15} />{monitoring ? 'Выключить прослушивание' : 'Прослушать эффект'}
              </button>
            ) : (
              <button type="button" className="button button-primary voice-monitor-button" onClick={onOpenStudio}>
                <Mic2 size={15} />Подключить микрофон в студии<ArrowRight size={14} />
              </button>
            )}
            {connected && <span className="voice-monitor-hint">Используйте наушники</span>}
          </div>
          {processingBypassed && (
            <div className="voice-bypass-notice"><Waves size={14} />В студии включён обход A/B. Выберите «С эффектами», чтобы услышать голосовой эффект.</div>
          )}
        </div>

        <div className={`voice-visual ${connected ? 'is-active' : ''}`} aria-hidden="true">
          <span className="voice-visual-glow" />
          <span className="voice-orbit voice-orbit-outer" />
          <span className="voice-orbit voice-orbit-inner" />
          <span className="voice-orbit-dot" />
          <div className="voice-orb-core"><SelectedIcon size={27} strokeWidth={1.6} /></div>
          <div className="voice-visualizer">
            {meterBars.map((height, index) => <i key={index} style={visualizerStyle(height, index)} />)}
          </div>
          <span className="voice-visual-caption">{connected ? 'LIVE SIGNAL' : selectedMode.detail}</span>
        </div>
      </section>

      <div className="voice-section-heading">
        <div><h2>Выберите голос</h2><p>Переключайтесь между режимами и настраивайте характер эффекта</p></div>
        <span className="voice-section-count">{String(voiceModes.length).padStart(2, '0')} РЕЖИМА</span>
      </div>

      <div className="voice-mode-grid" role="group" aria-label="Режим голосового эффекта">
        {voiceModes.map(({ id, title, description, detail, icon: Icon }, index) => {
          const selected = settings.mode === id
          return (
            <button
              type="button"
              key={id}
              className={`voice-mode-card panel ${selected ? 'is-selected' : ''}`}
              onClick={() => onSettingsChange({ ...settings, mode: id })}
              aria-pressed={selected}
              style={{ animationDelay: `${index * 65}ms` }}
            >
              <span className="voice-card-topline"><span>{detail}</span>{selected && <span className="voice-card-check"><Check size={12} /></span>}</span>
              <span className="voice-card-icon"><Icon size={21} strokeWidth={1.7} /></span>
              <span className="voice-card-copy"><strong>{title}</strong><span>{description}</span></span>
              <span className="voice-card-action">{selected ? 'Активен' : 'Выбрать'}<ArrowRight size={13} /></span>
            </button>
          )
        })}
      </div>

      <section className="voice-controls-panel panel">
        <div className="voice-controls-heading">
          <div className="voice-controls-title">
            <span className="voice-controls-icon"><SlidersHorizontal size={16} /></span>
            <div><h2>Тонкая настройка</h2><p>Сохранится на этом компьютере и будет применяться при подключении</p></div>
          </div>
          <span className={`voice-mode-tag ${settings.mode === 'natural' ? '' : 'is-active'}`}><Activity size={12} />{settings.mode === 'natural' ? 'Эффект выключен' : selectedMode.detail}</span>
        </div>
        <div className="voice-controls-grid">
          <RangeControl
            label="Смесь эффекта"
            value={settings.mix}
            min={0}
            max={100}
            step={1}
            format={(value) => `${value}%`}
            onChange={(value) => onSettingChange('mix', value)}
            disabled={settings.mode === 'natural'}
          />
          {settings.mode === 'robot' && (
            <>
              <RangeControl label="Частота модулятора" value={settings.robotFrequencyHz} min={20} max={140} step={2} format={(value) => `${value} Hz`} onChange={(value) => onSettingChange('robotFrequencyHz', value)} />
              <RangeControl label="Сатурация" value={settings.robotDrive} min={0} max={100} step={1} format={(value) => `${value}%`} onChange={(value) => onSettingChange('robotDrive', value)} />
            </>
          )}
          {settings.mode === 'radio' && (
            <RangeControl label="Полоса рации" value={settings.radioToneHz} min={1200} max={9000} step={100} format={(value) => `${(value / 1000).toFixed(1)} kHz`} onChange={(value) => onSettingChange('radioToneHz', value)} />
          )}
          {settings.mode === 'natural' && <div className="voice-neutral-hint"><AudioLines size={15} />Выберите «Робот» или «Рация», чтобы открыть параметры эффекта.</div>}
        </div>
      </section>

      <div className="voice-page-footnote"><span><Waves size={14} /></span>Голосовые эффекты обрабатываются локально. Для передачи звука используйте встроенный Stereo Mix Windows, если он доступен, или выберите виртуальный аудиовыход в настройках.</div>
    </div>
  )
}
