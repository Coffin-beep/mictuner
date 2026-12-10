/// <reference types="vite/client" />

import type { AppStatusSnapshot } from './update/types'

declare global {
  interface Window {
    mictuner?: {
      platform: string
      version: string
      windowAction: (action: 'minimize' | 'maximize' | 'close') => void
      getAppStatus: () => Promise<AppStatusSnapshot>
      refreshAppStatus: () => Promise<AppStatusSnapshot>
      openReleases: () => Promise<void>
      installUpdate: () => Promise<void>
    openWindowsSoundSettings: () => Promise<void>
    openWindowsVirtualCableWebsite: () => Promise<void>
    openBlackHoleWebsite: () => Promise<void>
      setupDiscordAudio: () => Promise<{ sinkName: string; created: boolean }>
      onAppStatus: (callback: (status: AppStatusSnapshot) => void) => () => void
    }
  }
}
