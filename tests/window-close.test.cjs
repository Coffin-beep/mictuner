const test = require('node:test')
const assert = require('node:assert/strict')
const {
  CLOSE_ACTION,
  CLOSE_ACTION_RESULT,
  createMainWindowCloseController,
} = require('../electron/window-close.cjs')

function createHarness({ trayAvailable = true, requestChoice } = {}) {
  let quitting = false
  let trayCalls = 0
  let quitCalls = 0
  const requests = []
  const errors = []
  const window = { id: 'main-window' }
  const controller = createMainWindowCloseController({
    app: { quit: () => { quitCalls += 1 } },
    hideToTray: () => {
      trayCalls += 1
      return trayAvailable
    },
    isQuitting: () => quitting,
    setQuitting: (value) => { quitting = value },
    requestChoice: requestChoice ?? ((requestedWindow) => requests.push(requestedWindow)),
    onError: (error) => { errors.push(error) },
  })

  return {
    controller,
    window,
    requests,
    errors,
    get quitting() { return quitting },
    get trayCalls() { return trayCalls },
    get quitCalls() { return quitCalls },
  }
}

function closeEvent() {
  return {
    prevented: false,
    preventDefault() { this.prevented = true },
  }
}

test('window close requests a renderer-owned prompt instead of a native system dialog', () => {
  const harness = createHarness()
  const event = closeEvent()

  harness.controller.handleClose(harness.window, event)

  assert.equal(event.prevented, true)
  assert.deepEqual(harness.requests, [harness.window])
  assert.equal(harness.errors.length, 0)
})

test('choosing tray hides the window without quitting', () => {
  const harness = createHarness()
  harness.controller.handleClose(harness.window, closeEvent())

  assert.equal(harness.controller.resolve(harness.window, CLOSE_ACTION.TRAY), CLOSE_ACTION_RESULT.RESOLVED)
  assert.equal(harness.trayCalls, 1)
  assert.equal(harness.quitCalls, 0)
  assert.equal(harness.quitting, false)

  const nextEvent = closeEvent()
  harness.controller.handleClose(harness.window, nextEvent)
  assert.equal(nextEvent.prevented, true)
  assert.equal(harness.requests.length, 2)
})

test('choosing full quit tells Electron to exit', () => {
  const harness = createHarness()
  harness.controller.handleClose(harness.window, closeEvent())

  assert.equal(harness.controller.resolve(harness.window, CLOSE_ACTION.QUIT), CLOSE_ACTION_RESULT.RESOLVED)
  assert.equal(harness.quitting, true)
  assert.equal(harness.quitCalls, 1)
  assert.equal(harness.trayCalls, 0)
})

test('cancel leaves the window open and permits a later close prompt', () => {
  const harness = createHarness()
  harness.controller.handleClose(harness.window, closeEvent())

  assert.equal(harness.controller.resolve(harness.window, CLOSE_ACTION.CANCEL), CLOSE_ACTION_RESULT.RESOLVED)
  assert.equal(harness.quitCalls, 0)
  assert.equal(harness.trayCalls, 0)

  harness.controller.handleClose(harness.window, closeEvent())
  assert.equal(harness.requests.length, 2)
})

test('only one renderer prompt is requested while a close choice is pending', () => {
  const harness = createHarness()
  const firstEvent = closeEvent()
  const secondEvent = closeEvent()

  harness.controller.handleClose(harness.window, firstEvent)
  harness.controller.handleClose(harness.window, secondEvent)

  assert.equal(firstEvent.prevented, true)
  assert.equal(secondEvent.prevented, true)
  assert.deepEqual(harness.requests, [harness.window])
})

test('failed tray handoff keeps the prompt pending so the user can choose another action', () => {
  const harness = createHarness({ trayAvailable: false })
  harness.controller.handleClose(harness.window, closeEvent())

  assert.equal(harness.controller.resolve(harness.window, CLOSE_ACTION.TRAY), CLOSE_ACTION_RESULT.TRAY_FAILED)
  assert.equal(harness.controller.resolve(harness.window, CLOSE_ACTION.QUIT), CLOSE_ACTION_RESULT.RESOLVED)
  assert.equal(harness.quitting, true)
  assert.equal(harness.quitCalls, 1)
})

test('stale windows and invalid actions cannot resolve a close prompt', () => {
  const harness = createHarness()
  const otherWindow = { id: 'other-window' }
  harness.controller.handleClose(harness.window, closeEvent())

  assert.equal(harness.controller.resolve(otherWindow, CLOSE_ACTION.CANCEL), CLOSE_ACTION_RESULT.IGNORED)
  assert.equal(harness.controller.resolve(harness.window, 'delete'), CLOSE_ACTION_RESULT.IGNORED)
  assert.equal(harness.controller.resolve(harness.window, CLOSE_ACTION.CANCEL), CLOSE_ACTION_RESULT.RESOLVED)
})

test('an already-quitting app closes without asking the renderer again', () => {
  let requestCalls = 0
  let quitting = true
  const controller = createMainWindowCloseController({
    app: { quit() {} },
    hideToTray: () => true,
    isQuitting: () => quitting,
    setQuitting: (value) => { quitting = value },
    requestChoice: () => { requestCalls += 1 },
  })
  const event = closeEvent()

  controller.handleClose({ id: 'main-window' }, event)

  assert.equal(event.prevented, false)
  assert.equal(requestCalls, 0)
})

test('a failed renderer notification releases the pending close state and reports the error', () => {
  const error = new Error('renderer is unavailable')
  const harness = createHarness({ requestChoice: () => { throw error } })
  const event = closeEvent()

  harness.controller.handleClose(harness.window, event)

  assert.equal(event.prevented, true)
  assert.deepEqual(harness.errors, [error])
  assert.equal(harness.controller.resolve(harness.window, CLOSE_ACTION.CANCEL), CLOSE_ACTION_RESULT.IGNORED)
})
