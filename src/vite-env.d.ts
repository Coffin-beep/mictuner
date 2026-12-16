/// <reference types="vite/client" />

import type { AppStatusSnapshot } from './update/types'
import type { MiniOverlayCommand, MiniOverlayState } from './mini-overlay-state'
import type { CloseAction, CloseActionResult } from './window-close-types'

declare global {
  interface Window {
    mictuner?: {
      platform: string
      version: string
      windowAction: (action: 'minimize' | 'maximize' | 'close') => void
      resolveCloseAction: (action: CloseAction) => Promise<CloseActionResult>
      onCloseRequest: (callback: () => void) => () => void
      openMiniMode: () => Promise<boolean>
      restoreMainWindow: () => Promise<boolean>
      closeMiniMode: () => Promise<boolean>
      getMiniState: () => Promise<MiniOverlayState>
      publishMiniState: (state: MiniOverlayState) => void
      sendMiniCommand: (command: MiniOverlayCommand) => void
      onMiniState: (callback: (state: MiniOverlayState) => void) => () => void
      onMiniCommand: (callback: (command: MiniOverlayCommand) => void) => () => void
      getAppStatus: () => Promise<AppStatusSnapshot>
      refreshAppStatus: () => Promise<AppStatusSnapshot>
      openReleases: () => Promise<void>
      installUpdate: () => Promise<void>
      openWindowsSoundSettings: () => Promise<void>
      openBlackHoleWebsite: () => Promise<void>
      setupDiscordAudio: () => Promise<{ sinkName: string; created: boolean }>
      onAppStatus: (callback: (status: AppStatusSnapshot) => void) => () => void
    }
  }
}
