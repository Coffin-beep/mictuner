export type HotkeyAction =
  | 'navigate-studio'
  | 'navigate-voices'
  | 'navigate-profiles'
  | 'navigate-settings'
  | 'toggle-microphone'
  | 'toggle-monitoring'
  | 'toggle-output'
  | 'toggle-bypass'
  | 'toggle-recording'
  | 'undo-settings'
  | 'redo-settings'

export interface HotkeyShortcut {
  code: string
  ctrlOrMeta: boolean
  alt: boolean
  shift: boolean
}

export type HotkeyMap = Record<HotkeyAction, HotkeyShortcut | null>

export interface HotkeyActionInfo {
  id: HotkeyAction
  label: string
  description: string
}

export const HOTKEY_ACTIONS: readonly HotkeyActionInfo[]
export const DEFAULT_HOTKEYS: HotkeyMap
export const LEGACY_REDO_HOTKEY: HotkeyShortcut
export function normalizeHotkeyMap(value: unknown): HotkeyMap
export function readHotkeyMap(): HotkeyMap
export function shortcutFromKeyboardEvent(event: Pick<KeyboardEvent, 'code' | 'ctrlKey' | 'metaKey' | 'altKey' | 'shiftKey'>): HotkeyShortcut | null
export function matchesHotkey(event: Pick<KeyboardEvent, 'code' | 'ctrlKey' | 'metaKey' | 'altKey' | 'shiftKey'>, shortcut: HotkeyShortcut | null): boolean
export function areHotkeysEqual(left: HotkeyShortcut | null, right: HotkeyShortcut | null): boolean
export function formatHotkey(shortcut: HotkeyShortcut | null): string
