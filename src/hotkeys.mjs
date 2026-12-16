export const HOTKEY_ACTIONS = [
  { id: 'navigate-studio', label: 'Открыть студию', description: 'Микрофон, обработка и уровни' },
  { id: 'navigate-voices', label: 'Открыть Voice Lab', description: 'Голоса и эффекты' },
  { id: 'navigate-profiles', label: 'Открыть профили', description: 'Сохранённые настройки обработки' },
  { id: 'navigate-settings', label: 'Открыть настройки', description: 'Устройства, темы и сочетания клавиш' },
  { id: 'toggle-microphone', label: 'Микрофон', description: 'Подключить или отключить устройство' },
  { id: 'toggle-monitoring', label: 'Прослушивание', description: 'Включить или выключить звук в наушниках' },
  { id: 'toggle-output', label: 'Вывод звука', description: 'Включить или выключить отправку звука на выбранный выход' },
  { id: 'toggle-bypass', label: 'Обход обработки A/B', description: 'Переключить чистый и обработанный сигнал' },
  { id: 'toggle-recording', label: 'Тестовая запись', description: 'Начать или остановить запись' },
  { id: 'undo-settings', label: 'Отменить настройку', description: 'Вернуть предыдущее изменение в студии' },
  { id: 'redo-settings', label: 'Повторить настройку', description: 'Повторить отменённое изменение в студии' },
]

export const DEFAULT_HOTKEYS = {
  'navigate-studio': { code: 'Digit1', ctrlOrMeta: true, alt: true, shift: false },
  'navigate-voices': { code: 'Digit2', ctrlOrMeta: true, alt: true, shift: false },
  'navigate-profiles': { code: 'Digit3', ctrlOrMeta: true, alt: true, shift: false },
  'navigate-settings': { code: 'Digit4', ctrlOrMeta: true, alt: true, shift: false },
  'toggle-microphone': { code: 'KeyM', ctrlOrMeta: true, alt: true, shift: false },
  'toggle-monitoring': { code: 'KeyH', ctrlOrMeta: true, alt: true, shift: false },
  'toggle-output': { code: 'KeyO', ctrlOrMeta: true, alt: true, shift: false },
  'toggle-bypass': { code: 'KeyB', ctrlOrMeta: true, alt: true, shift: false },
  'toggle-recording': { code: 'KeyR', ctrlOrMeta: true, alt: true, shift: false },
  'undo-settings': { code: 'KeyZ', ctrlOrMeta: true, alt: false, shift: false },
  'redo-settings': { code: 'KeyY', ctrlOrMeta: true, alt: false, shift: false },
}

export const LEGACY_REDO_HOTKEY = { code: 'KeyZ', ctrlOrMeta: true, alt: false, shift: true }

const STORAGE_KEY = 'mictuner.hotkeys'
const modifierCodes = new Set(['AltLeft', 'AltRight', 'ControlLeft', 'ControlRight', 'MetaLeft', 'MetaRight', 'OSLeft', 'OSRight', 'ShiftLeft', 'ShiftRight'])
const isRecord = (value) => typeof value === 'object' && value !== null && !Array.isArray(value)

function normalizeShortcut(value) {
  if (!isRecord(value) || typeof value.code !== 'string') return null
  const code = value.code.trim()
  if (!/^[A-Za-z][A-Za-z0-9]{0,39}$/.test(code) || code === 'Unidentified' || modifierCodes.has(code)) return null

  const ctrlOrMeta = value.ctrlOrMeta === true
  const alt = value.alt === true
  const shift = value.shift === true
  if (!ctrlOrMeta && !alt) return null
  return { code, ctrlOrMeta, alt, shift }
}

function shortcutKey(shortcut) {
  return `${shortcut.code}|${Number(shortcut.ctrlOrMeta)}|${Number(shortcut.alt)}|${Number(shortcut.shift)}`
}

export function normalizeHotkeyMap(value) {
  const stored = isRecord(value) ? value : {}
  const normalized = {}
  const assigned = new Set()

  for (const { id } of HOTKEY_ACTIONS) {
    const hasStoredValue = Object.prototype.hasOwnProperty.call(stored, id) && stored[id] !== undefined
    const storedValue = stored[id]
    let shortcut = hasStoredValue && storedValue === null
      ? null
      : normalizeShortcut(hasStoredValue ? storedValue : DEFAULT_HOTKEYS[id]) ?? { ...DEFAULT_HOTKEYS[id] }

    if (shortcut && assigned.has(shortcutKey(shortcut))) shortcut = null
    if (shortcut) assigned.add(shortcutKey(shortcut))
    normalized[id] = shortcut
  }

  return normalized
}

export function readHotkeyMap() {
  try {
    if (typeof localStorage === 'undefined') return normalizeHotkeyMap(null)
    const saved = localStorage.getItem(STORAGE_KEY)
    return saved ? normalizeHotkeyMap(JSON.parse(saved)) : normalizeHotkeyMap(null)
  } catch {
    return normalizeHotkeyMap(null)
  }
}

export function shortcutFromKeyboardEvent(event) {
  const code = typeof event.code === 'string' ? event.code.trim() : ''
  if (!code || modifierCodes.has(code) || code === 'Unidentified') return null

  const ctrlOrMeta = Boolean(event.ctrlKey || event.metaKey)
  const alt = Boolean(event.altKey)
  const shift = Boolean(event.shiftKey)
  if (!ctrlOrMeta && !alt) return null
  return { code, ctrlOrMeta, alt, shift }
}

export function matchesHotkey(event, shortcut) {
  if (!shortcut || !event || typeof event.code !== 'string') return false
  return event.code === shortcut.code
    && Boolean(event.ctrlKey || event.metaKey) === shortcut.ctrlOrMeta
    && Boolean(event.altKey) === shortcut.alt
    && Boolean(event.shiftKey) === shortcut.shift
}

export function areHotkeysEqual(left, right) {
  return Boolean(left && right && shortcutKey(left) === shortcutKey(right))
}

export function formatHotkey(shortcut) {
  if (!shortcut) return 'Не назначено'
  const parts = []
  if (shortcut.ctrlOrMeta) parts.push('Ctrl/Cmd')
  if (shortcut.alt) parts.push('Alt')
  if (shortcut.shift) parts.push('Shift')

  const code = shortcut.code
  const punctuation = {
    Backquote: '`',
    BracketLeft: '[',
    BracketRight: ']',
    Backslash: '\\',
    Comma: ',',
    Equal: '=',
    Minus: '−',
    Period: '.',
    Quote: "'",
    Semicolon: ';',
    Slash: '/',
    Space: 'Пробел',
    Tab: 'Tab',
    Enter: 'Enter',
    Escape: 'Esc',
    Backspace: 'Backspace',
    Delete: 'Delete',
    ArrowUp: '↑',
    ArrowDown: '↓',
    ArrowLeft: '←',
    ArrowRight: '→',
    PageUp: 'Page Up',
    PageDown: 'Page Down',
    Home: 'Home',
    End: 'End',
    Insert: 'Insert',
  }
  const keyLabel = punctuation[code]
    ?? (/^Key[A-Z]$/.test(code) ? code.slice(3) : null)
    ?? (/^Digit[0-9]$/.test(code) ? code.slice(5) : null)
    ?? (/^Numpad[0-9]$/.test(code) ? `Num ${code.slice(6)}` : null)
    ?? code

  parts.push(keyLabel)
  return parts.join(' + ')
}
