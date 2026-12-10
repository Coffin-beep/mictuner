const UPDATE_FEED_URL = 'https://github.com/Coffin-beep/mictuner/releases/latest/download/'

function configureUpdaterFeed(autoUpdater, version) {
  autoUpdater.requestHeaders = {
    'Cache-Control': 'no-cache',
    'User-Agent': `MicTune/${version}`,
  }
  autoUpdater.setFeedURL({ provider: 'generic', url: UPDATE_FEED_URL })
}

module.exports = { UPDATE_FEED_URL, configureUpdaterFeed }
