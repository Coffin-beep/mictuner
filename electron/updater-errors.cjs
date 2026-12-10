const NETWORK_ERROR_CODES = new Set([
  'ECONNREFUSED',
  'ECONNRESET',
  'ENETUNREACH',
  'ENOTFOUND',
  'EAI_AGAIN',
  'ETIMEDOUT',
  'ERR_NETWORK',
])

function formatUpdaterError(error) {
  const code = typeof error?.code === 'string' ? error.code : ''
  const message = typeof error?.message === 'string' ? error.message.trim() : String(error ?? '').trim()

  if (code === 'ERR_UPDATER_CHANNEL_FILE_NOT_FOUND') {
    return 'Манифест обновления пока недоступен на GitHub. Возможно, релиз ещё публикуется. Повторите проверку позже.'
  }
  if (code === 'ERR_UPDATER_LATEST_VERSION_NOT_FOUND') {
    return 'Не удалось получить актуальный релиз с GitHub. Проверьте доступ к github.com и повторите попытку.'
  }
  if (code === 'ERR_UPDATER_INVALID_UPDATE_INFO') {
    return 'GitHub вернул некорректный манифест обновления. Повторите попытку позже.'
  }
  if (NETWORK_ERROR_CODES.has(code)) {
    return `Нет соединения с сервером обновлений GitHub (${code}). Проверьте интернет, VPN или прокси.`
  }

  const detail = [code, message.split(/\r?\n/, 1)[0]]
    .filter(Boolean)
    .join(': ')
    .slice(0, 220)
  return detail
    ? `Не удалось проверить обновления. Причина: ${detail}`
    : 'Не удалось проверить обновления. Проверьте подключение к интернету и попробуйте снова.'
}

module.exports = { formatUpdaterError }
