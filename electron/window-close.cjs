const CLOSE_DIALOG_RESPONSE = Object.freeze({
  TRAY: 0,
  QUIT: 1,
  CANCEL: 2,
})

const CLOSE_DIALOG_OPTIONS = Object.freeze({
  type: 'question',
  title: 'Закрыть MicTune?',
  message: 'Что сделать с приложением?',
  detail: 'При сворачивании в трей MicTune продолжит работать в фоне. Главное окно можно вернуть через значок MicTune.',
  buttons: Object.freeze(['Свернуть в трей', 'Закрыть полностью', 'Отмена']),
  defaultId: CLOSE_DIALOG_RESPONSE.CANCEL,
  cancelId: CLOSE_DIALOG_RESPONSE.CANCEL,
  noLink: true,
})

function createMainWindowCloseHandler({ app, dialog, hideToTray, isQuitting, setQuitting, onTrayFailure = () => {}, onError = () => {} }) {
  let closePromptOpen = false

  return (window, event) => {
    if (isQuitting()) return

    event.preventDefault()
    if (closePromptOpen) return

    closePromptOpen = true
    Promise.resolve()
      .then(() => dialog.showMessageBox(window, {
        ...CLOSE_DIALOG_OPTIONS,
        buttons: [...CLOSE_DIALOG_OPTIONS.buttons],
      }))
      .then(({ response }) => {
        if (response === CLOSE_DIALOG_RESPONSE.TRAY) {
          if (!hideToTray(window)) onTrayFailure(window)
          return
        }

        if (response === CLOSE_DIALOG_RESPONSE.QUIT) {
          setQuitting(true)
          app.quit()
        }
      })
      .catch((error) => onError(error, window))
      .finally(() => {
        closePromptOpen = false
      })
  }
}

module.exports = {
  CLOSE_DIALOG_OPTIONS,
  CLOSE_DIALOG_RESPONSE,
  createMainWindowCloseHandler,
}
