const assert = require('node:assert/strict')
const { test } = require('node:test')
const { formatUpdaterError } = require('../electron/updater-errors.cjs')
const { UPDATE_FEED_URL, configureUpdaterFeed } = require('../electron/updater-config.cjs')

test('configures the updater to fetch platform manifests from GitHub latest assets', () => {
  const calls = []
  const updater = { setFeedURL: (feed) => calls.push(feed) }

  configureUpdaterFeed(updater, '1.6.1')

  assert.deepEqual(updater.requestHeaders, {
    'Cache-Control': 'no-cache',
    'User-Agent': 'MicTune/1.6.1',
  })
  assert.deepEqual(calls, [{ provider: 'generic', url: UPDATE_FEED_URL }])
  assert.ok(UPDATE_FEED_URL.endsWith('/releases/latest/download/'))
})

test('explains network failures without hiding the error code', () => {
  const message = formatUpdaterError(Object.assign(new Error('connect ETIMEDOUT'), { code: 'ETIMEDOUT' }))

  assert.match(message, /Нет соединения с сервером обновлений GitHub/)
  assert.match(message, /ETIMEDOUT/)
})

test('explains when a release manifest is not available yet', () => {
  const message = formatUpdaterError(Object.assign(new Error('missing latest.yml'), { code: 'ERR_UPDATER_CHANNEL_FILE_NOT_FOUND' }))

  assert.match(message, /Манифест обновления пока недоступен/)
  assert.match(message, /релиз ещё публикуется/)
})

test('preserves a concise diagnostic for unexpected updater failures', () => {
  const message = formatUpdaterError(Object.assign(new Error('Unexpected provider failure\nstack details'), { code: 'ERR_UPDATER_UNKNOWN' }))

  assert.match(message, /ERR_UPDATER_UNKNOWN: Unexpected provider failure/)
  assert.doesNotMatch(message, /stack details/)
  assert.ok(message.length <= 300)
})
