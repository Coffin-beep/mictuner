import { useEffect, useState } from 'react'
import { AudioLines, ChevronLeft, ChevronRight, Maximize2, Mic2, MicOff, X } from 'lucide-react'
import { EMPTY_MINI_OVERLAY_STATE, MINI_EFFECT_LABELS, type MiniOverlayCommand, type MiniOverlayState } from '../mini-overlay-state'
import { getMiniMeterPercent } from '../mini-mode.mjs'
import { readAppTheme } from '../theme'

function formatLevel(db: number) {
  return Number.isFinite(db) ? `${Math.round(db)} dBFS` : '−∞ dBFS'
}

export default function MiniOverlay() {
  const [state, setState] = useState<MiniOverlayState>(EMPTY_MINI_OVERLAY_STATE)
  const desktop = window.mictuner
  const meterPercent = getMiniMeterPercent(state.peakDb)

  useEffect(() => {
    const theme = readAppTheme()
    document.documentElement.dataset.theme = theme
    document.documentElement.style.colorScheme = theme === 'light' ? 'light' : 'dark'

    if (!desktop) return
    const unsubscribe = desktop.onMiniState(setState)
    void desktop.getMiniState().then(setState).catch(() => undefined)
    return unsubscribe
  }, [desktop])

  const sendCommand = (command: MiniOverlayCommand) => desktop?.sendMiniCommand(command)

  return (
    <main className="mini-overlay" aria-label="Мини-режим MicTune">
      <header className="mini-overlay-header">
        <div className="mini-overlay-brand">
          <span className="mini-overlay-mark"><AudioLines size={15} /></span>
          <strong>MicTune</strong>
          <span className="mini-overlay-tag">МИНИ</span>
        </div>
        <div className="mini-overlay-window-actions">
          <button type="button" className="mini-overlay-window-button" onClick={() => void desktop?.restoreMainWindow()} aria-label="Вернуть главное окно" title="Главное окно">
            <Maximize2 size={14} />
          </button>
          <button type="button" className="mini-overlay-window-button is-close" onClick={() => void desktop?.closeMiniMode()} aria-label="Закрыть мини-режим" title="Закрыть мини-режим">
            <X size={15} />
          </button>
        </div>
      </header>

      <section className={`mini-overlay-meter ${state.connected ? 'is-connected' : ''}`} aria-label="Уровень микрофона">
        <div className="mini-overlay-meter-copy">
          <span>ВХОД</span>
          <strong>{formatLevel(state.peakDb)}</strong>
        </div>
        <div
          className="mini-overlay-meter-track"
          role="meter"
          aria-label="Пиковый уровень микрофона"
          aria-valuemin={-60}
          aria-valuemax={0}
          aria-valuenow={state.connected && Number.isFinite(state.peakDb) ? Math.max(-60, Math.min(0, Math.round(state.peakDb))) : -60}
        >
          <span className="mini-overlay-meter-fill" style={{ width: `${meterPercent}%` }} />
        </div>
        <small className="mini-overlay-device" title={state.activeDeviceName || undefined}>
          {state.connected ? state.activeDeviceName || 'Микрофон подключён' : 'Микрофон отключён'}
        </small>
      </section>

      <footer className="mini-overlay-controls">
        <button
          type="button"
          className={`mini-overlay-mute ${state.muted ? 'is-muted' : ''}`}
          onClick={() => sendCommand({ type: 'toggle-mute' })}
          disabled={!state.connected || !desktop}
          aria-pressed={state.muted}
          aria-label={state.muted ? 'Включить микрофон' : 'Выключить микрофон'}
          title={state.muted ? 'Включить микрофон' : 'Выключить микрофон'}
        >
          {state.muted ? <MicOff size={15} /> : <Mic2 size={15} />}
          <span>{state.muted ? 'MUTED' : 'МИКРОФОН'}</span>
        </button>

        <div className="mini-overlay-effect" role="group" aria-label="Переключение эффекта">
          <button type="button" className="mini-overlay-effect-arrow" onClick={() => sendCommand({ type: 'cycle-effect', direction: -1 })} disabled={!desktop} aria-label="Предыдущий эффект" title="Предыдущий эффект">
            <ChevronLeft size={16} />
          </button>
          <div className="mini-overlay-effect-name" aria-live="polite">
            <small>ЭФФЕКТ</small>
            <strong>{MINI_EFFECT_LABELS[state.mode]}</strong>
          </div>
          <button type="button" className="mini-overlay-effect-arrow" onClick={() => sendCommand({ type: 'cycle-effect', direction: 1 })} disabled={!desktop} aria-label="Следующий эффект" title="Следующий эффект">
            <ChevronRight size={16} />
          </button>
        </div>
      </footer>
    </main>
  )
}
