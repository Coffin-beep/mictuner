const CLOSE_ACTION = Object.freeze({
  TRAY: 'tray',
  QUIT: 'quit',
  CANCEL: 'cancel',
})

const CLOSE_ACTION_RESULT = Object.freeze({
  RESOLVED: 'resolved',
  TRAY_FAILED: 'tray-failed',
  IGNORED: 'ignored',
})

const VALID_CLOSE_ACTIONS = new Set(Object.values(CLOSE_ACTION))

function createMainWindowCloseController({
  app,
  hideToTray,
  isQuitting,
  setQuitting,
  requestChoice,
  onError = () => {},
}) {
  let pendingWindow = null

  function handleClose(window, event) {
    if (isQuitting()) return

    event.preventDefault()
    if (pendingWindow) return

    pendingWindow = window
    try {
      requestChoice(window)
    } catch (error) {
      pendingWindow = null
      onError(error, window)
    }
  }

  function resolve(window, action) {
    if (!VALID_CLOSE_ACTIONS.has(action) || pendingWindow !== window) {
      return CLOSE_ACTION_RESULT.IGNORED
    }

    if (action === CLOSE_ACTION.CANCEL) {
      pendingWindow = null
      return CLOSE_ACTION_RESULT.RESOLVED
    }

    if (action === CLOSE_ACTION.TRAY) {
      if (!hideToTray(window)) return CLOSE_ACTION_RESULT.TRAY_FAILED
      pendingWindow = null
      return CLOSE_ACTION_RESULT.RESOLVED
    }

    pendingWindow = null
    setQuitting(true)
    app.quit()
    return CLOSE_ACTION_RESULT.RESOLVED
  }

  return { handleClose, resolve }
}

module.exports = {
  CLOSE_ACTION,
  CLOSE_ACTION_RESULT,
  createMainWindowCloseController,
}
