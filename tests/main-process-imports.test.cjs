const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const { test } = require('node:test')

const mainProcessSource = fs.readFileSync(path.join(__dirname, '../electron/main.cjs'), 'utf8')

test('Electron close workflow uses a renderer-owned prompt without native system dialogs', () => {
  assert.doesNotMatch(mainProcessSource, /\bdialog\b|showMessageBox/)
  assert.ok(mainProcessSource.includes("webContents.send('mictuner:close:request')"))
  assert.ok(mainProcessSource.includes("ipcMain.handle('mictuner:close:respond'"))
})
