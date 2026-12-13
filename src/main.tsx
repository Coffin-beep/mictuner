import React from 'react'
import ReactDOM from 'react-dom/client'
import '@fontsource-variable/inter'
import '@fontsource/dm-mono/400.css'
import '@fontsource/dm-mono/500.css'
import App from './App'
import MiniOverlay from './components/MiniOverlay'
import './styles.css'

const isMiniMode = new URLSearchParams(window.location.search).get('mini') === '1'
if (isMiniMode) document.documentElement.dataset.windowMode = 'mini'

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    {isMiniMode ? <MiniOverlay /> : <App />}
  </React.StrictMode>,
)
