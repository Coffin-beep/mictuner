import { useEffect, useRef } from 'react'
import { AudioLines, ArrowRight, CircleAlert, Minimize2, Power, Radio, X } from 'lucide-react'
import type { CloseAction } from '../window-close-types'

interface CloseConfirmationDialogProps {
  state: 'confirm' | 'tray-error'
  busy: boolean
  onChoose: (action: CloseAction) => void | Promise<void>
}

export default function CloseConfirmationDialog({ state, busy, onChoose }: CloseConfirmationDialogProps) {
  const dialogRef = useRef<HTMLElement>(null)
  const stayOpenRef = useRef<HTMLButtonElement>(null)
  const onChooseRef = useRef(onChoose)
  const busyRef = useRef(busy)
  onChooseRef.current = onChoose
  busyRef.current = busy

  useEffect(() => {
    const previousFocus = document.activeElement instanceof HTMLElement ? document.activeElement : null
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault()
        if (!busyRef.current) onChooseRef.current('cancel')
        return
      }
      if (event.key !== 'Tab') return

      const buttons = Array.from(dialogRef.current?.querySelectorAll<HTMLButtonElement>('button:not(:disabled)') ?? [])
      if (!buttons.length) return
      const first = buttons[0]
      const last = buttons.at(-1)
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault()
        last?.focus()
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault()
        first?.focus()
      }
    }

    document.addEventListener('keydown', handleKeyDown)
    return () => {
      document.removeEventListener('keydown', handleKeyDown)
      if (previousFocus?.isConnected) previousFocus.focus()
    }
  }, [])

  useEffect(() => {
    stayOpenRef.current?.focus()
  }, [state])

  const choose = (action: CloseAction) => {
    if (!busy) void onChoose(action)
  }

  return (
    <div
      className="modal-backdrop close-choice-backdrop"
      role="presentation"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget && !busy) choose('cancel')
      }}
    >
      <section
        ref={dialogRef}
        className={`close-choice-modal panel ${state === 'tray-error' ? 'has-error' : ''}`}
        role="dialog"
        aria-modal="true"
        aria-labelledby="close-choice-title"
        aria-describedby="close-choice-description"
        aria-busy={busy}
      >
        <header className="close-choice-header">
          <div className="close-choice-brand">
            <span className="close-choice-brand-mark"><AudioLines size={18} /></span>
            <span><strong>MicTune</strong><small>ЗАВЕРШЕНИЕ РАБОТЫ</small></span>
          </div>
          <span className="close-choice-index"><i /> СИСТЕМНОЕ ДЕЙСТВИЕ</span>
        </header>

        {state === 'tray-error' ? (
          <div className="close-choice-content close-choice-error-content">
            <span className="close-choice-error-mark"><CircleAlert size={23} /></span>
            <p className="close-choice-eyebrow">ТРЕЙ НЕДОСТУПЕН</p>
            <h2 id="close-choice-title">Не удалось свернуть MicTune</h2>
            <p id="close-choice-description" className="close-choice-description" role="alert">
              Значок приложения не создался. Окно останется открытым — можно повторить попытку или выбрать другое действие.
            </p>
            <div className="close-choice-options">
              <button type="button" className="close-choice-option is-tray" onClick={() => choose('tray')} disabled={busy}>
                <span className="close-choice-option-icon"><Minimize2 size={18} /></span>
                <span className="close-choice-option-copy"><strong>Повторить сворачивание</strong><small>Попробовать ещё раз создать значок</small></span>
                <ArrowRight size={16} />
              </button>
              <button type="button" className="close-choice-option is-quit" onClick={() => choose('quit')} disabled={busy}>
                <span className="close-choice-option-icon"><Power size={18} /></span>
                <span className="close-choice-option-copy"><strong>Закрыть полностью</strong><small>Остановить обработку микрофона и выйти</small></span>
                <ArrowRight size={16} />
              </button>
            </div>
            <button ref={stayOpenRef} type="button" className="close-choice-stay" onClick={() => choose('cancel')} disabled={busy}>
              <X size={14} /> Остаться в приложении
            </button>
          </div>
        ) : (
          <div className="close-choice-content">
            <div className="close-choice-intro">
              <div className="close-choice-illustration" aria-hidden="true">
                <span className="close-choice-illustration-ring" />
                <span className="close-choice-illustration-core"><Radio size={23} /></span>
                <span className="close-choice-illustration-wave"><i /><i /><i /><i /><i /><i /><i /></span>
              </div>
              <div>
                <p className="close-choice-eyebrow">МИКРОФОН И ЭФФЕКТЫ</p>
                <h2 id="close-choice-title">Что сделать с MicTune?</h2>
                <p id="close-choice-description" className="close-choice-description">
                  В трее приложение продолжит работать. Полный выход остановит обработку и прослушивание.
                </p>
              </div>
            </div>

            <div className="close-choice-options">
              <button type="button" className="close-choice-option is-tray" onClick={() => choose('tray')} disabled={busy}>
                <span className="close-choice-option-icon"><Minimize2 size={18} /></span>
                <span className="close-choice-option-copy"><strong>Свернуть в трей</strong><small>Оставить голосовые эффекты работать в фоне</small></span>
                <ArrowRight size={16} />
              </button>
              <button type="button" className="close-choice-option is-quit" onClick={() => choose('quit')} disabled={busy}>
                <span className="close-choice-option-icon"><Power size={18} /></span>
                <span className="close-choice-option-copy"><strong>Закрыть полностью</strong><small>Завершить MicTune и освободить микрофон</small></span>
                <ArrowRight size={16} />
              </button>
            </div>

            <footer className="close-choice-footer">
              <span><i /> Настройки сохраняются автоматически</span>
              <button ref={stayOpenRef} type="button" className="close-choice-stay" onClick={() => choose('cancel')} disabled={busy}>
                <X size={14} /> Остаться открытым
              </button>
            </footer>
          </div>
        )}
      </section>
    </div>
  )
}
