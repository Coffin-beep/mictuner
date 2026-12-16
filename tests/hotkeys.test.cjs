const assert = require('node:assert/strict')
const { test } = require('node:test')

let hotkeys

test('load hotkey helpers', async () => {
  hotkeys = await import('../src/hotkeys.mjs')
})

test('default hotkeys cover every action without collisions', () => {
  const defaults = hotkeys.normalizeHotkeyMap(null)
  const assigned = Object.values(defaults).filter(Boolean)
  assert.equal(assigned.length, hotkeys.HOTKEY_ACTIONS.length)
  assert.equal(new Set(assigned.map((binding) => `${binding.code}:${binding.ctrlOrMeta}:${binding.alt}:${binding.shift}`)).size, assigned.length)
})

test('output routing and headphone monitoring have separate hotkey actions', () => {
  const defaults = hotkeys.normalizeHotkeyMap(null)
  assert.notDeepEqual(defaults['toggle-output'], defaults['toggle-monitoring'])
  assert.equal(hotkeys.HOTKEY_ACTIONS.find(({ id }) => id === 'toggle-output')?.label, 'Вывод звука')
  assert.equal(hotkeys.HOTKEY_ACTIONS.find(({ id }) => id === 'toggle-monitoring')?.label, 'Прослушивание')
})

test('stored hotkeys are bounded to known actions and preserve explicitly cleared bindings', () => {
  const normalized = hotkeys.normalizeHotkeyMap({
    'navigate-studio': { code: 'KeyQ', ctrlOrMeta: true, alt: false, shift: true },
    'navigate-voices': null,
    'unknown-action': { code: 'KeyX', ctrlOrMeta: true, alt: false, shift: false },
  })

  assert.deepEqual(normalized['navigate-studio'], { code: 'KeyQ', ctrlOrMeta: true, alt: false, shift: true })
  assert.equal(normalized['navigate-voices'], null)
  assert.deepEqual(normalized['navigate-profiles'], hotkeys.DEFAULT_HOTKEYS['navigate-profiles'])
  assert.equal(Object.hasOwn(normalized, 'unknown-action'), false)
})

test('invalid and duplicate bindings cannot activate multiple actions', () => {
  const duplicate = { code: 'KeyQ', ctrlOrMeta: true, alt: true, shift: false }
  const normalized = hotkeys.normalizeHotkeyMap({
    'navigate-studio': duplicate,
    'navigate-voices': duplicate,
    'navigate-profiles': { code: 'KeyP', ctrlOrMeta: false, alt: false, shift: true },
  })

  assert.deepEqual(normalized['navigate-studio'], duplicate)
  assert.equal(normalized['navigate-voices'], null)
  assert.deepEqual(normalized['navigate-profiles'], hotkeys.DEFAULT_HOTKEYS['navigate-profiles'])
})

test('captured shortcuts require Ctrl/Cmd or Alt and match the exact modifier set', () => {
  const plainKey = { code: 'KeyQ', ctrlKey: false, metaKey: false, altKey: false, shiftKey: false }
  assert.equal(hotkeys.shortcutFromKeyboardEvent(plainKey), null)
  assert.equal(hotkeys.shortcutFromKeyboardEvent({ ...plainKey, code: 'ControlLeft', ctrlKey: true }), null)

  const shortcut = hotkeys.shortcutFromKeyboardEvent({ ...plainKey, ctrlKey: true, altKey: true })
  assert.deepEqual(shortcut, { code: 'KeyQ', ctrlOrMeta: true, alt: true, shift: false })
  assert.equal(hotkeys.matchesHotkey({ ...plainKey, metaKey: true, altKey: true }, shortcut), true)
  assert.equal(hotkeys.matchesHotkey({ ...plainKey, ctrlKey: true }, shortcut), false)
})

test('shortcut labels use readable key names and unassigned actions are clear', () => {
  assert.equal(hotkeys.formatHotkey({ code: 'Digit2', ctrlOrMeta: true, alt: true, shift: false }), 'Ctrl/Cmd + Alt + 2')
  assert.equal(hotkeys.formatHotkey({ code: 'ArrowUp', ctrlOrMeta: false, alt: true, shift: true }), 'Alt + Shift + ↑')
  assert.equal(hotkeys.formatHotkey(null), 'Не назначено')
})
