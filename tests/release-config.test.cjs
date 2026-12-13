const assert = require('node:assert/strict')
const fs = require('node:fs')
const os = require('node:os')
const path = require('node:path')
const { test } = require('node:test')
const packageConfig = require('../package.json')
const { verifyUpdateMetadata } = require('../scripts/verify-update-metadata.cjs')

test('publishes the declared MIT license with the desktop package', () => {
  assert.equal(packageConfig.license, 'MIT')
  assert.equal(fs.existsSync(path.join(__dirname, '../LICENSE')), true)
  assert.ok(packageConfig.build.files.includes('LICENSE'))
})

test('Windows installer artifact name is safe and matches the update URL', () => {
  const pattern = packageConfig.build.win.artifactName
  const installerName = pattern
    .replace('${productName}', packageConfig.build.productName)
    .replace('${version}', packageConfig.version)
    .replace('${ext}', 'exe')

  assert.equal(installerName, `${packageConfig.build.productName}-Setup-${packageConfig.version}.exe`)
  assert.doesNotMatch(installerName, /\s/)
})

test('rejects update metadata that points to an installer absent from the build artifacts', (t) => {
  const outputDir = fs.mkdtempSync(path.join(os.tmpdir(), 'mictuner-update-assets-'))
  t.after(() => fs.rmSync(outputDir, { recursive: true, force: true }))

  fs.writeFileSync(path.join(outputDir, 'latest.yml'), [
    'version: 1.7.1',
    'files:',
    '  - url: MicTune-Setup-1.7.1.exe',
    '    sha512: placeholder',
    'path: MicTune-Setup-1.7.1.exe',
    '',
  ].join('\n'))
  fs.writeFileSync(path.join(outputDir, 'MicTune.Setup.1.7.1.exe'), 'placeholder')

  assert.throws(
    () => verifyUpdateMetadata(outputDir),
    /Update manifest references missing asset: .*MicTune-Setup-1\.7\.1\.exe/,
  )

  fs.renameSync(
    path.join(outputDir, 'MicTune.Setup.1.7.1.exe'),
    path.join(outputDir, 'MicTune-Setup-1.7.1.exe'),
  )
  assert.deepEqual(verifyUpdateMetadata(outputDir), ['MicTune-Setup-1.7.1.exe'])
})
