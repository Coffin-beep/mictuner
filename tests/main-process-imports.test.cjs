const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const { test } = require('node:test')

const mainProcessSource = fs.readFileSync(path.join(__dirname, '../electron/main.cjs'), 'utf8')

test('Electron main process imports the dialog API used by the close workflow', () => {
  assert.match(
    mainProcessSource,
    /const\s*\{[^}]*\bdialog\b[^}]*\}\s*=\s*require\(['"]electron['"]\)/s,
  )
  assert.match(mainProcessSource, /dialog\.showMessageBox/)
})
