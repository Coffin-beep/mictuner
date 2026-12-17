import { useEffect, useMemo, useState, type CSSProperties, type FormEvent } from 'react'
import {
  Activity,
  ArrowRight,
  AudioLines,
  Bird,
  Bot,
  Check,
  Ghost,
  Clock3,
  Headphones,
  Heart,
  Laugh,
  Megaphone,
  Mic2,
  Phone,
  Radio,
  Save,
  SlidersHorizontal,
  Sparkles,
  Trash2,
  WandSparkles,
  Volume2,
  Waves,
  X,
} from 'lucide-react'
import type { AudioMeterSnapshot, VoiceEffectMode, VoiceSettings } from '../audio/types'
import { DEFAULT_VOICE_SETTINGS } from '../audio/types'
import { formatDb, RangeControl } from '../components/Controls'
import type { SavedVoicePreset } from '../voice-presets'

interface VoicePageProps {
  settings: VoiceSettings
  onSettingsChange: (next: VoiceSettings) => void
  onSettingChange: <K extends keyof VoiceSettings>(key: K, value: VoiceSettings[K]) => void
  savedPresets: SavedVoicePreset[]
  onSavePreset: (name: string) => void
  onApplyPreset: (preset: SavedVoicePreset) => void
  onDeletePreset: (id: string) => void
  connected: boolean
  outputEnabled: boolean
  onOutputEnabledChange: (enabled: boolean) => void
  monitoring: boolean
  monitorSharesOutputRoute: boolean
  onMonitoringChange: (enabled: boolean) => void
  snapshot: AudioMeterSnapshot
  processingBypassed: boolean
  onOpenStudio: () => void
}

type VoiceModeInfo = {
  id: VoiceEffectMode
  title: string
  description: string
  detail: string
  icon: typeof AudioLines
  settings: Partial<VoiceSettings>
}

const voiceModes: VoiceModeInfo[] = [
  {
    id: 'natural', title: 'Чистый', description: 'Обработанный микрофон без смены тембра', detail: 'NATURAL', icon: AudioLines,
    settings: { mode: 'natural', mix: 78 },
  },
  {
    id: 'robot', title: 'Робот', description: 'Кольцевая модуляция и регулируемая сатурация', detail: 'SYNTH', icon: Bot,
    settings: { mode: 'robot', mix: 80, robotFrequencyHz: 48, robotDrive: 28 },
  },
  {
    id: 'radio', title: 'Рация', description: 'Узкая полоса частот для связи и игр', detail: 'RADIO', icon: Radio,
    settings: { mode: 'radio', mix: 72, radioToneHz: 2_800 },
  },
  {
    id: 'deep', title: 'Ниже', description: 'Пониженный тон для более глубокого звучания', detail: 'PITCH −', icon: Waves,
    settings: { mode: 'deep', mix: 82, pitchSemitones: -5 },
  },
  {
    id: 'chipmunk', title: 'Выше', description: 'Повышенный тон с сохранением разборчивости', detail: 'PITCH +', icon: Sparkles,
    settings: { mode: 'chipmunk', mix: 78, pitchSemitones: 5 },
  },
  {
    id: 'cartoon', title: 'Мультяшка', description: 'Прыгучий высокий тембр с пружинной подачей и коротким эхом', detail: 'BOING', icon: Laugh,
    settings: { mode: 'cartoon', mix: 88, pitchSemitones: 7, robotDrive: 38 },
  },
  {
    id: 'duck', title: 'Утка', description: 'Носовой тембр с кваканьем и быстрой плавающей высотой', detail: 'QUACK', icon: Bird,
    settings: { mode: 'duck', mix: 90, pitchSemitones: 4, robotDrive: 56 },
  },
  {
    id: 'goblin', title: 'Гоблин', description: 'Низкий рычащий голос с хриплой сатурацией', detail: 'GOBLIN', icon: Ghost,
    settings: { mode: 'goblin', mix: 90, pitchSemitones: -7, robotDrive: 58 },
  },
  {
    id: 'anime', title: 'Аниме-гёрл', description: 'Живая обработка микрофона: высокий женственный тембр с поднятыми формантами и звонкой подачей', detail: 'ANIME GIRL', icon: Sparkles,
    settings: { mode: 'anime', mix: 96, pitchSemitones: 10, formantShiftSemitones: 5.5, toneHz: 8_000 },
  },
  {
    id: 'crying', title: 'Заплаканный голос', description: 'Живой дрожащий тембр с надломом, мягким тремоло и плавающей высотой', detail: 'CRYING VOICE', icon: Heart,
    settings: { mode: 'crying', mix: 90, pitchSemitones: 3, cryingIntensity: 64 },
  },
  {
    id: 'alien', title: 'Инопланетянин', description: 'Сдвиг тона, модуляция и плотная сатурация', detail: 'ALIEN', icon: WandSparkles,
    settings: { mode: 'alien', mix: 76, pitchSemitones: 3, robotFrequencyHz: 42, robotDrive: 42 },
  },
  {
    id: 'telephone', title: 'Телефон', description: 'Компактный диапазон, как у старого телефона', detail: 'BAND PASS', icon: Phone,
    settings: { mode: 'telephone', mix: 80, toneHz: 3_400, robotDrive: 18 },
  },
  {
    id: 'megaphone', title: 'Мегафон', description: 'Яркая середина и контролируемая перегрузка', detail: 'LOUD', icon: Megaphone,
    settings: { mode: 'megaphone', mix: 82, toneHz: 5_600, robotDrive: 58 },
  },
  {
    id: 'echo', title: 'Эхо', description: 'Пространственный повтор с регулируемой отдачей', detail: 'DELAY', icon: Clock3,
    settings: { mode: 'echo', mix: 72, echoDelayMs: 280, echoFeedback: 28 },
  },
  {
    id: 'room', title: 'Комната', description: 'Мягкий стереоревербератор добавляет голосу объём без отдельных повторов', detail: 'ROOM REVERB', icon: Waves,
    settings: { mode: 'room', mix: 78, roomSize: 56 },
  },
  {
    id: 'barrel', title: 'Бочка', description: 'Полый тембр с несколькими металлическими резонансами и коротким эхом', detail: 'BARREL VOICE', icon: Waves,
    settings: { mode: 'barrel', mix: 88, toneHz: 2_500, robotDrive: 55 },
  },
  {
    id: 'tank', title: 'Танк', description: 'Глухой металлический интерком и приглушённый гул двигателя', detail: 'TANK COMMS', icon: Waves,
    settings: { mode: 'tank', mix: 84, sceneLevel: 55 },
  },
  {
    id: 'trench', title: 'Окоп', description: 'Полевая рация, пролёт снаряда по стереополю, неровные очереди и раскаты взрывов', detail: 'FIELD RADIO', icon: Radio,
    settings: { mode: 'trench', mix: 86, radioToneHz: 2_200, sceneLevel: 82 },
  },
]

const readFavoriteIds = () => {
  try {
    const saved = localStorage.getItem('mictuner.favorite-voices')
    const value: unknown = saved ? JSON.parse(saved) : []
    return Array.isArray(value) ? value.filter((id): id is VoiceEffectMode => voiceModes.some((mode) => mode.id === id)) : []
  } catch {
    return []
  }
}

const formatPitch = (value: number) => {
  const absoluteValue = Math.abs(value)
  const lastTwo = absoluteValue % 100
  const last = absoluteValue % 10
  const unit = lastTwo >= 11 && lastTwo <= 14
    ? 'полутонов'
    : last === 1
      ? 'полутон'
      : last >= 2 && last <= 4
        ? 'полутона'
        : 'полутонов'
  return `${value > 0 ? '+' : ''}${value} ${unit}`
}

export default function VoicePage({
  settings,
  onSettingsChange,
  onSettingChange,
  savedPresets,
  onSavePreset,
  onApplyPreset,
  onDeletePreset,
  connected,
  outputEnabled,
  onOutputEnabledChange,
  monitoring,
  monitorSharesOutputRoute,
  onMonitoringChange,
  snapshot,
  processingBypassed,
  onOpenStudio,
}: VoicePageProps) {
  const [favorites, setFavorites] = useState<VoiceEffectMode[]>(readFavoriteIds)
  const [favoritesOnly, setFavoritesOnly] = useState(false)
  const [saveDialogOpen, setSaveDialogOpen] = useState(false)
  const [presetName, setPresetName] = useState('')
  const selectedMode = voiceModes.find((mode) => mode.id === settings.mode) ?? voiceModes[0]
  const SelectedIcon = selectedMode.icon
  const visibleModes = favoritesOnly ? voiceModes.filter((mode) => favorites.includes(mode.id)) : voiceModes
  const trenchSceneActive = connected && !processingBypassed && settings.sceneLevel > 0
  const trenchSceneStatus = !connected
    ? 'Подключите микрофон'
    : processingBypassed
      ? 'Эффекты в обходе A/B'
      : settings.sceneLevel <= 0
        ? 'Окружение выключено'
        : 'Сцена активна'
  const visualizerBars = useMemo(() => {
    const waveform = snapshot.waveform
    const count = 32
    return Array.from({ length: count }, (_, index) => {
      const sampleIndex = Math.floor(index * waveform.length / count)
      const amplitude = Math.abs(waveform[sampleIndex] ?? 0)
      return Math.max(12, Math.min(100, Math.round(amplitude * 310 + 15)))
    })
  }, [snapshot.waveform])
  const signalLevel = useMemo(() => {
    if (!connected || !snapshot.waveform.length) return 0
    const meanSquare = snapshot.waveform.reduce((sum, sample) => sum + sample * sample, 0) / snapshot.waveform.length
    return Math.min(1, Math.sqrt(meanSquare) * 4)
  }, [connected, snapshot.waveform])
  const voiceVisualStyle = { '--voice-signal-scale': `${1 + signalLevel * 0.08}` } as CSSProperties

  useEffect(() => {
    try { localStorage.setItem('mictuner.favorite-voices', JSON.stringify(favorites)) } catch { /* Favorites still work in this session. */ }
  }, [favorites])

  const selectMode = (mode: VoiceModeInfo) => {
    if (settings.mode === mode.id) return
    onSettingsChange({ ...settings, ...mode.settings, mode: mode.id })
  }
  const toggleFavorite = (mode: VoiceEffectMode) => {
    setFavorites((current) => current.includes(mode)
      ? current.filter((favorite) => favorite !== mode)
      : [...current, mode])
  }
  const savePreset = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    const name = presetName.trim()
    if (!name) return
    onSavePreset(name)
    setPresetName('')
    setSaveDialogOpen(false)
  }
  const resetCurrentVoice = () => {
    const modeDefaults = voiceModes.find((mode) => mode.id === settings.mode)
    onSettingsChange({ ...DEFAULT_VOICE_SETTINGS, ...modeDefaults?.settings, mode: settings.mode })
  }
  const visualizerStyle = (height: number, index: number) => ({
    '--bar-height': `${height}%`,
    '--bar-delay': `${index * -53}ms`,
  }) as CSSProperties

  return (
    <div className="page-shell subpage voice-page">
      <div className="page-heading">
        <div>
          <div className="breadcrumb">Рабочее место <span>/</span> Voice Lab</div>
          <h1>Голоса и эффекты</h1>
          <p className="page-description">Выберите характер голоса, настройте эффект и сохраните свою комбинацию</p>
        </div>
        <div className={`voice-connection-chip ${connected ? 'is-connected' : ''}`}>
          <span />{connected ? 'Микрофон активен' : 'Микрофон отключён'}
        </div>
      </div>

      <section className={`voice-hero panel voice-mode-${settings.mode} ${connected ? 'is-live' : ''}`}>
        <div className="voice-hero-copy">
          <div className="voice-eyebrow"><span className="voice-eyebrow-mark"><WandSparkles size={14} /></span> VOICE LAB <span className="voice-eyebrow-separator">/</span> ЛОКАЛЬНЫЕ ЭФФЕКТЫ</div>
          <div className="voice-current-label"><span className="voice-current-indicator" /> СЕЙЧАС ВЫБРАНО</div>
          <h2>{selectedMode.title}</h2>
          <p>{selectedMode.description}. Звук обрабатывается на компьютере и не отправляется в облако.</p>
          <div className="voice-readouts">
            <span className="voice-readout"><span className="voice-readout-label">ВХОД</span><strong>{connected ? formatDb(snapshot.inputDb) : 'Ожидание'}</strong></span>
            <span className="voice-readout-divider" />
            <span className="voice-readout"><span className="voice-readout-label">ВЫХОД</span><strong>{connected ? formatDb(snapshot.outputDb) : '−∞ dB'}</strong></span>
          </div>
          <div className="voice-hero-actions">
            {connected ? (
              <>
                <button
                  type="button"
                  className={`button ${outputEnabled ? 'button-primary' : 'button-secondary'} voice-monitor-button`}
                  onClick={() => onOutputEnabledChange(!outputEnabled)}
                  aria-pressed={outputEnabled}
                >
                  <Volume2 size={15} />{outputEnabled ? 'Вывод звука включён' : 'Включить вывод звука'}
                </button>
                <button
                  type="button"
                  className={`button ${monitoring ? 'button-primary' : 'button-secondary'} voice-monitor-button`}
                  onClick={() => onMonitoringChange(!monitoring)}
                  aria-pressed={monitoring}
                >
                  <Headphones size={15} />{monitoring ? 'Прослушивание включено' : 'Включить прослушивание'}
                </button>
              </>
            ) : (
              <button type="button" className="button button-primary voice-monitor-button" onClick={onOpenStudio}>
                <Mic2 size={15} />Подключить микрофон<ArrowRight size={14} />
              </button>
            )}
            {connected && <span className="voice-monitor-hint">{monitorSharesOutputRoute ? 'Устройства совпадают — используется общий аудиопоток' : 'Переключатели работают независимо'}</span>}
          </div>
          {processingBypassed && (
            <div className="voice-bypass-notice"><Waves size={14} />В студии включён обход A/B. Вернитесь к варианту «С эффектами», чтобы услышать голосовой эффект.</div>
          )}
        </div>

        <div className={`voice-visual ${connected ? 'is-active' : ''}`} style={voiceVisualStyle} aria-label={connected ? 'Визуализация сигнала микрофона' : 'Визуализация ожидает сигнал'}>
          <span className="voice-visual-glow" />
          <span className="voice-orbit voice-orbit-outer" />
          <span className="voice-orbit voice-orbit-inner" />
          <span className="voice-orbit-dot" />
          <div className="voice-orb-core"><SelectedIcon size={27} strokeWidth={1.6} /></div>
          <div className="voice-visualizer">
            {visualizerBars.map((height, index) => <i key={index} style={visualizerStyle(height, index)} />)}
          </div>
          <span className="voice-visual-caption">{connected ? 'LIVE SIGNAL' : selectedMode.detail}</span>
        </div>
      </section>

      {settings.mode === 'trench' && (
        <section className={`trench-scene-panel panel ${trenchSceneActive ? 'is-live' : ''}`} aria-label="Сцена «Окоп»">
          <div className="trench-scene-overview">
            <div className="trench-scene-copy">
              <div className="trench-scene-kicker"><span className="trench-scene-live-mark" /> FIELD SCENE <span>·</span> 01</div>
              <div className="trench-scene-title-row">
                <h2>Пространственная сцена боя</h2>
                <span className={`trench-scene-status ${trenchSceneActive ? 'is-live' : ''}`}><i />{trenchSceneStatus}</span>
              </div>
              <p>Свист снаряда набирает громкость и проходит через стереополе. Вместо редкого одиночного хлопка — короткие очереди с разным ритмом и дальними отражениями.</p>
            </div>
            <div className={`trench-scene-scope ${trenchSceneActive ? 'is-active' : ''}`} aria-hidden="true">
              <span className="trench-scope-ring trench-scope-ring-outer" />
              <span className="trench-scope-ring trench-scope-ring-inner" />
              <span className="trench-scope-sweep" />
              <span className="trench-scope-blip trench-scope-blip-one" />
              <span className="trench-scope-blip trench-scope-blip-two" />
              <span className="trench-scope-center"><Radio size={20} /></span>
              <div className="trench-scope-spectrum">
                {Array.from({ length: 28 }, (_, index) => {
                  const height = 18 + Math.abs(Math.sin(index * 1.73)) * 64
                  return <i key={index} style={{ '--trench-bar-height': `${height}%`, '--trench-bar-delay': `${index * -49}ms` } as CSSProperties} />
                })}
              </div>
              <span className="trench-scope-caption">STEREO FIELD · {settings.sceneLevel}%</span>
            </div>
          </div>
          <div className="trench-scene-features">
            <div className="trench-scene-feature">
              <span className="trench-feature-icon"><Waves size={16} /></span>
              <span><strong>Пролёт снаряда</strong><small>Нарастающий свист и движение по стерео</small></span>
            </div>
            <div className="trench-scene-feature">
              <span className="trench-feature-icon"><Activity size={16} /></span>
              <span><strong>Неровные очереди</strong><small>По 4–6 выстрелов с живым интервалом</small></span>
            </div>
            <div className="trench-scene-feature">
              <span className="trench-feature-icon"><Radio size={16} /></span>
              <span><strong>Дистанция и эхо</strong><small>Ближние удары и глухие дальние раскаты</small></span>
            </div>
          </div>
        </section>
      )}

      <section className="voice-library-section" aria-labelledby="voice-library-title">
        <div className="voice-section-heading">
          <div><h2 id="voice-library-title">Библиотека голосов</h2><p>{voiceModes.length} готовых режимов · выберите карточку, чтобы применить</p></div>
          <div className="voice-library-tools">
            <button type="button" className={`voice-filter-button ${!favoritesOnly ? 'is-active' : ''}`} onClick={() => setFavoritesOnly(false)} aria-pressed={!favoritesOnly}>
              Все <span>{voiceModes.length}</span>
            </button>
            <button type="button" className={`voice-filter-button ${favoritesOnly ? 'is-active' : ''}`} onClick={() => setFavoritesOnly(true)} aria-pressed={favoritesOnly}>
              <Heart size={13} /> Избранное <span>{favorites.length}</span>
            </button>
          </div>
        </div>

        {visibleModes.length ? (
          <div className="voice-mode-grid" role="group" aria-label="Режим голосового эффекта">
            {visibleModes.map((mode, index) => {
              const selected = settings.mode === mode.id
              const favorite = favorites.includes(mode.id)
              const Icon = mode.icon
              return (
                <article
                  className={`voice-card-shell panel ${selected ? 'is-selected' : ''}`}
                  key={mode.id}
                  style={{ animationDelay: `${index * 35}ms` }}
                >
                  <button
                    type="button"
                    className="voice-card-select"
                    onClick={() => selectMode(mode)}
                    aria-pressed={selected}
                  >
                    <span className="voice-card-topline"><span>{mode.detail}</span>{selected && <span className="voice-card-check"><Check size={12} /></span>}</span>
                    <span className="voice-card-icon"><Icon size={20} strokeWidth={1.8} /></span>
                    <span className="voice-card-copy"><strong>{mode.title}</strong><span>{mode.description}</span></span>
                    <span className="voice-card-action">{selected ? 'Активен' : 'Выбрать'}<ArrowRight size={13} /></span>
                  </button>
                  <button
                    type="button"
                    className={`voice-favorite-button ${favorite ? 'is-favorite' : ''}`}
                    onClick={() => toggleFavorite(mode.id)}
                    aria-label={favorite ? `Убрать «${mode.title}» из избранного` : `Добавить «${mode.title}» в избранное`}
                    aria-pressed={favorite}
                    title={favorite ? 'Убрать из избранного' : 'В избранное'}
                  >
                    <Heart size={15} fill={favorite ? 'currentColor' : 'none'} />
                  </button>
                </article>
              )
            })}
          </div>
        ) : (
          <div className="voice-empty-favorites panel">
            <Heart size={18} />
            <strong>Пока нет избранных голосов</strong>
            <span>Нажмите на сердечко в карточке эффекта, чтобы добавить его сюда.</span>
            <button type="button" className="text-button" onClick={() => setFavoritesOnly(false)}>Показать все голоса</button>
          </div>
        )}
      </section>

      <section className="voice-presets-panel panel">
        <div className="voice-presets-head">
          <div className="voice-controls-title">
            <span className="voice-controls-icon"><Save size={16} /></span>
            <div><h2>Мои голосовые пресеты</h2><p>Сохраните эффект вместе с параметрами, чтобы быстро вернуться к нему позже</p></div>
          </div>
          <button type="button" className="button button-secondary voice-save-button" onClick={() => setSaveDialogOpen(true)}><Save size={14} /> Сохранить текущий голос</button>
        </div>
        {savedPresets.length ? (
          <div className="saved-voice-list">
            {savedPresets.map((preset) => {
              const presetMode = voiceModes.find((mode) => mode.id === preset.settings.mode)
              return (
                <div className="saved-voice-item" key={preset.id}>
                  <button type="button" className="saved-voice-apply" onClick={() => onApplyPreset(preset)}>
                    <span className="saved-voice-icon">{presetMode ? <presetMode.icon size={15} /> : <AudioLines size={15} />}</span>
                    <span><strong>{preset.name}</strong><small>{presetMode?.title ?? 'Чистый'} · смесь {preset.settings.mix}%</small></span>
                    <ArrowRight size={14} />
                  </button>
                  <button type="button" className="icon-button saved-voice-delete" onClick={() => onDeletePreset(preset.id)} aria-label={`Удалить пресет ${preset.name}`} title="Удалить пресет"><Trash2 size={14} /></button>
                </div>
              )
            })}
          </div>
        ) : (
          <div className="voice-empty-presets"><span><Sparkles size={15} /></span><p><strong>Своих пресетов пока нет.</strong> Настройте эффект и сохраните его — он появится здесь.</p></div>
        )}
      </section>

      <section className="voice-controls-panel panel">
        <div className="voice-controls-heading">
          <div className="voice-controls-title">
            <span className="voice-controls-icon"><SlidersHorizontal size={16} /></span>
            <div><h2>Тонкая настройка · {selectedMode.title}</h2><p>Меняйте параметры на слух — настройки сохраняются автоматически</p></div>
          </div>
          <div className="voice-control-actions">
            <span className={`voice-mode-tag ${settings.mode === 'natural' ? '' : 'is-active'}`}><Activity size={12} />{settings.mode === 'natural' ? 'Эффект выключен' : selectedMode.detail}</span>
            <button type="button" className="icon-button voice-reset-button" onClick={resetCurrentVoice} aria-label="Сбросить параметры этого голоса" title="Сбросить параметры"><X size={14} /></button>
          </div>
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
          {(settings.mode === 'robot' || settings.mode === 'alien') && (
            <>
              <RangeControl label="Частота модуляции" value={settings.robotFrequencyHz} min={20} max={140} step={2} format={(value) => `${value} Hz`} onChange={(value) => onSettingChange('robotFrequencyHz', value)} />
              <RangeControl label="Сатурация" value={settings.robotDrive} min={0} max={100} step={1} format={(value) => `${value}%`} onChange={(value) => onSettingChange('robotDrive', value)} />
            </>
          )}
          {(settings.mode === 'radio' || settings.mode === 'trench') && (
            <RangeControl label="Верхняя граница полосы" value={settings.radioToneHz} min={1_200} max={settings.mode === 'trench' ? 2_600 : 9_000} step={100} format={(value) => `${(value / 1000).toFixed(1)} kHz`} onChange={(value) => onSettingChange('radioToneHz', value)} />
          )}
          {(settings.mode === 'tank' || settings.mode === 'trench') && (
            <RangeControl label="Громкость окружения" value={settings.sceneLevel} min={0} max={100} step={1} format={(value) => `${value}%`} onChange={(value) => onSettingChange('sceneLevel', value)} />
          )}
          {(settings.mode === 'deep' || settings.mode === 'chipmunk' || settings.mode === 'cartoon' || settings.mode === 'duck' || settings.mode === 'goblin' || settings.mode === 'anime' || settings.mode === 'crying' || settings.mode === 'alien') && (
            <RangeControl
              label={settings.mode === 'anime' ? 'Высота голоса' : 'Сдвиг тона'}
              value={settings.pitchSemitones}
              min={settings.mode === 'deep' || settings.mode === 'goblin' ? -12 : settings.mode === 'anime' ? 6 : settings.mode === 'crying' ? 0 : 1}
              max={settings.mode === 'deep' ? -1 : settings.mode === 'goblin' ? -2 : settings.mode === 'anime' ? 12 : settings.mode === 'crying' ? 6 : 12}
              step={1}
              format={formatPitch}
              onChange={(value) => onSettingChange('pitchSemitones', value)}
            />
          )}
          {settings.mode === 'cartoon' && (
            <RangeControl label="Прыгучесть" value={settings.robotDrive} min={0} max={100} step={1} format={(value) => `${value}%`} onChange={(value) => onSettingChange('robotDrive', value)} />
          )}
          {settings.mode === 'duck' && (
            <RangeControl label="Кряканье" value={settings.robotDrive} min={0} max={100} step={1} format={(value) => `${value}%`} onChange={(value) => onSettingChange('robotDrive', value)} />
          )}
          {settings.mode === 'goblin' && (
            <RangeControl label="Хриплость" value={settings.robotDrive} min={0} max={100} step={1} format={(value) => `${value}%`} onChange={(value) => onSettingChange('robotDrive', value)} />
          )}
          {settings.mode === 'anime' && (
            <div className="voice-formant-setting">
              <RangeControl
                label="Сдвиг формант"
                value={settings.formantShiftSemitones}
                min={-6}
                max={6}
                step={0.5}
                format={(value) => `${value > 0 ? '+' : ''}${Number.isInteger(value) ? value : value.toLocaleString('ru-RU', { maximumFractionDigits: 1 })} ст.`}
                onChange={(value) => onSettingChange('formantShiftSemitones', value)}
              />
              <p>Меняет резонансы тембра отдельно от высоты голоса.</p>
            </div>
          )}
          {settings.mode === 'crying' && (
            <RangeControl
              label="Дрожь и надлом"
              value={settings.cryingIntensity}
              min={0}
              max={100}
              step={1}
              format={(value) => `${value}%`}
              onChange={(value) => onSettingChange('cryingIntensity', value)}
            />
          )}
          {(settings.mode === 'telephone' || settings.mode === 'megaphone') && (
            <RangeControl label="Яркость тембра" value={settings.toneHz} min={1_600} max={9_000} step={100} format={(value) => `${(value / 1000).toFixed(1)} kHz`} onChange={(value) => onSettingChange('toneHz', value)} />
          )}
          {settings.mode === 'anime' && (
            <RangeControl label="Яркость тембра" value={settings.toneHz} min={4_500} max={9_000} step={100} format={(value) => `${(value / 1000).toFixed(1)} kHz`} onChange={(value) => onSettingChange('toneHz', value)} />
          )}
          {settings.mode === 'barrel' && (
            <>
              <RangeControl label="Глухота" value={settings.toneHz} min={1_200} max={4_500} step={100} format={(value) => `${(value / 1000).toFixed(1)} kHz`} onChange={(value) => onSettingChange('toneHz', value)} />
              <RangeControl label="Резонанс" value={settings.robotDrive} min={0} max={100} step={1} format={(value) => `${value}%`} onChange={(value) => onSettingChange('robotDrive', value)} />
            </>
          )}
          {settings.mode === 'megaphone' && (
            <RangeControl label="Перегрузка" value={settings.robotDrive} min={0} max={100} step={1} format={(value) => `${value}%`} onChange={(value) => onSettingChange('robotDrive', value)} />
          )}
          {settings.mode === 'echo' && (
            <>
              <RangeControl label="Задержка" value={settings.echoDelayMs} min={80} max={650} step={10} format={(value) => `${value} ms`} onChange={(value) => onSettingChange('echoDelayMs', value)} />
              <RangeControl label="Повторы" value={settings.echoFeedback} min={0} max={72} step={1} format={(value) => `${value}%`} onChange={(value) => onSettingChange('echoFeedback', value)} />
            </>
          )}
          {settings.mode === 'room' && (
            <div className="voice-room-setting">
              <RangeControl label="Размер комнаты" value={settings.roomSize} min={0} max={100} step={1} format={(value) => `${value}%`} onChange={(value) => onSettingChange('roomSize', value)} />
              <p>Увеличивайте размер для более длинного, широкого хвоста реверберации.</p>
            </div>
          )}
          {settings.mode === 'natural' && <div className="voice-neutral-hint"><AudioLines size={15} />Выберите один из эффектов выше, чтобы открыть его параметры.</div>}
        </div>
      </section>

      <div className="voice-page-footnote">
        <span><Waves size={14} /></span>
        {settings.mode === 'trench' && settings.sceneLevel > 0
          ? 'При включённом «Выводе звука» голос, эффект рации и звуки сцены «Окоп» отправляются по выбранному маршруту. «Прослушивание» отдельно включает воспроизведение в наушниках.'
          : settings.mode === 'tank' && settings.sceneLevel > 0
            ? 'При включённом «Выводе звука» голос и гул двигателя отправляются по выбранному маршруту. «Прослушивание» отдельно включает воспроизведение в наушниках.'
            : settings.mode === 'room'
              ? '«Комната» добавляет короткие стереоотражения с затухающим хвостом, а не повторяет фразу как эффект «Эхо». Размер помещения меняет длину и плотность реверберации.'
              : 'Голос обрабатывается локально. Включите «Вывод звука» для выбранного маршрута и отдельно «Прослушивание» для наушников.'}
        {' '}{window.mictuner?.platform === 'win32' && 'Для Windows выберите CABLE Input (VB-Audio Virtual Cable) как выход MicTune, а CABLE Output — как микрофон целевого приложения.'}
      </div>

      {saveDialogOpen && (
        <div className="modal-backdrop" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) setSaveDialogOpen(false) }}>
          <form className="save-profile-modal panel" onSubmit={savePreset}>
            <div className="modal-icon"><Save size={18} /></div>
            <h2>Сохранить голосовой пресет</h2>
            <p>Сохранится выбранный эффект и все его параметры на этом компьютере.</p>
            <label className="field-label" htmlFor="voice-preset-name">Название</label>
            <input id="voice-preset-name" autoFocus maxLength={32} value={presetName} onChange={(event) => setPresetName(event.currentTarget.value)} placeholder="Например, голос для стрима" />
            <div className="modal-actions">
              <button type="button" className="button button-secondary" onClick={() => setSaveDialogOpen(false)}>Отмена</button>
              <button type="submit" className="button button-primary" disabled={!presetName.trim()}>Сохранить</button>
            </div>
          </form>
        </div>
      )}
    </div>
  )
}
