const fs = require('node:fs')
const path = require('node:path')

function unquote(value) {
  if ((value.startsWith('"') && value.endsWith('"')) || (value.startsWith("'") && value.endsWith("'"))) {
    return value.slice(1, -1)
  }
  return value
}

function findReferencedAssets(manifest) {
  const assets = [...manifest.matchAll(/^\s*-\s+url:\s*(.+?)\s*$/gm)]
    .map((match) => unquote(match[1]))
  const legacyPath = manifest.match(/^path:\s*(.+?)\s*$/m)

  if (legacyPath) assets.push(unquote(legacyPath[1]))
  return [...new Set(assets)]
}

function verifyUpdateMetadata(outputDir) {
  const manifestPath = path.join(outputDir, 'latest.yml')
  if (!fs.existsSync(manifestPath)) {
    throw new Error(`Update manifest not found: ${manifestPath}`)
  }

  const assets = findReferencedAssets(fs.readFileSync(manifestPath, 'utf8'))
  if (assets.length === 0) {
    throw new Error(`No installer assets referenced in ${manifestPath}`)
  }

  for (const asset of assets) {
    if (!/^[A-Za-z0-9][A-Za-z0-9._-]*$/.test(asset)) {
      throw new Error(`Unsafe or unsupported update asset name in ${manifestPath}: ${asset}`)
    }

    const assetPath = path.join(outputDir, asset)
    if (!fs.existsSync(assetPath) || !fs.statSync(assetPath).isFile()) {
      throw new Error(`Update manifest references missing asset: ${assetPath}`)
    }
  }

  const installers = assets.filter((asset) => asset.toLowerCase().endsWith('.exe'))
  if (installers.length === 0) {
    throw new Error(`No Windows installer referenced in ${manifestPath}`)
  }

  return installers
}

if (require.main === module) {
  const outputDir = process.argv[2] || 'release'
  const installers = verifyUpdateMetadata(outputDir)
  console.log(`Verified update manifest references packaged installer(s): ${installers.join(', ')}`)
}

module.exports = { findReferencedAssets, verifyUpdateMetadata }
