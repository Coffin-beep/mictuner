/// <reference types="vite/client" />

interface Window {
  mictuner?: {
    platform: string
    version: string
    windowAction: (action: 'minimize' | 'maximize' | 'close') => void
  }
}
