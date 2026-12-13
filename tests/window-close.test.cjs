const test = require('node:test')
const assert = require('node:assert/strict')
const {
  CLOSE_DIALOG_OPTIONS,
  CLOSE_DIALOG_RESPONSE,
  createMainWindowCloseHandler,
} = require('../electron/window-close.cjs')

const nextTurn = () => new Promise((resolve) => setImmediate(resolve))

function createHarness(dialogResult) {
  let quitting = false
  let trayCalls = 0
  let quitCalls = 0
  let trayFailureCalls = 0
  const dialogCalls = []
  const errors = []
  const window = { id: 'main-window' }
  const handler = createMainWindowCloseHandler({
    app: { quit: () => { quitCalls += 1 } },
    dialog: {
      showMessageBox: (parent, options) => {
        dialogCalls.push({ parent, options })
        return typeof dialogResult === 'function' ? dialogResult() : dialogResult
      },
    },
    hideToTray: () => {
      trayCalls += 1
      return true
    },
    isQuitting: () => quitting,
    setQuitting: (value) => { quitting = value },
    onTrayFailure: () => { trayFailureCalls += 1 },
    onError: (error) => { errors.push(error) },
  })

  return {
    handler,
    window,
    dialogCalls,
    errors,
    get quitting() { return quitting },
    get trayCalls() { return trayCalls },
    get quitCalls() { return quitCalls },
    get trayFailureCalls() { return trayFailureCalls },
  }
}

function closeEvent() {
  return {
    prevented: false,
    preventDefault() { this.prevented = true },
  }
}

test('the close prompt offers tray, full quit, and cancel with cancel as the safe default', () => {
  assert.deepEqual(CLOSE_DIALOG_OPTIONS.buttons, ['Свернуть в трей', 'Закрыть полностью', 'Отмена'])
  assert.equal(CLOSE_DIALOG_OPTIONS.defaultId, CLOSE_DIALOG_RESPONSE.CANCEL)
  assert.equal(CLOSE_DIALOG_OPTIONS.cancelId, CLOSE_DIALOG_RESPONSE.CANCEL)
})

test('choosing tray prevents closing the main window and hides it without quitting', async () => {
  const harness = createHarness(Promise.resolve({ response: CLOSE_DIALOG_RESPONSE.TRAY }))
  const event = closeEvent()

  harness.handler(harness.window, event)
  assert.equal(event.prevented, true)
  await nextTurn()

  assert.equal(harness.dialogCalls.length, 1)
  assert.equal(harness.dialogCalls[0].parent, harness.window)
  assert.deepEqual(harness.dialogCalls[0].options.buttons, CLOSE_DIALOG_OPTIONS.buttons)
  assert.equal(harness.trayCalls, 1)
  assert.equal(harness.quitCalls, 0)
  assert.equal(harness.quitting, false)
})

test('choosing full quit tells Electron to exit', async () => {
  const harness = createHarness(Promise.resolve({ response: CLOSE_DIALOG_RESPONSE.QUIT }))
  const event = closeEvent()

  harness.handler(harness.window, event)
  await nextTurn()

  assert.equal(event.prevented, true)
  assert.equal(harness.quitting, true)
  assert.equal(harness.quitCalls, 1)
  assert.equal(harness.trayCalls, 0)
})

test('cancel leaves the main window open and does not hide it to tray', async () => {
  const harness = createHarness(Promise.resolve({ response: CLOSE_DIALOG_RESPONSE.CANCEL }))
  const event = closeEvent()

  harness.handler(harness.window, event)
  await nextTurn()

  assert.equal(event.prevented, true)
  assert.equal(harness.quitCalls, 0)
  assert.equal(harness.trayCalls, 0)
})

test('only one close dialog can be open at a time', async () => {
  let resolveDialog
  const dialogResult = new Promise((resolve) => { resolveDialog = resolve })
  const harness = createHarness(() => dialogResult)
  const firstEvent = closeEvent()
  const secondEvent = closeEvent()

  harness.handler(harness.window, firstEvent)
  harness.handler(harness.window, secondEvent)
  await nextTurn()

  assert.equal(firstEvent.prevented, true)
  assert.equal(secondEvent.prevented, true)
  assert.equal(harness.dialogCalls.length, 1)

  resolveDialog({ response: CLOSE_DIALOG_RESPONSE.CANCEL })
  await nextTurn()
  assert.equal(harness.errors.length, 0)
})

test('an already-quitting app is allowed to close without another prompt', () => {
  let dialogCalls = 0
  const handler = createMainWindowCloseHandler({
    app: { quit() {} },
    dialog: { showMessageBox() { dialogCalls += 1 } },
    hideToTray: () => true,
    isQuitting: () => true,
    setQuitting() {},
  })
  const event = closeEvent()

  handler({ id: 'main-window' }, event)

  assert.equal(event.prevented, false)
  assert.equal(dialogCalls, 0)
})

test('reports a failed tray handoff without quitting', async () => {
  let trayFailureCalls = 0
  let quitting = false
  const handler = createMainWindowCloseHandler({
    app: { quit() { throw new Error('should not quit') } },
    dialog: { showMessageBox: async () => ({ response: CLOSE_DIALOG_RESPONSE.TRAY }) },
    hideToTray: () => false,
    isQuitting: () => quitting,
    setQuitting: (value) => { quitting = value },
    onTrayFailure: () => { trayFailureCalls += 1 },
  })
  const event = closeEvent()

  handler({ id: 'main-window' }, event)
  await nextTurn()

  assert.equal(event.prevented, true)
  assert.equal(trayFailureCalls, 1)
  assert.equal(quitting, false)
})
