export type UpdatePhase =
  | 'idle'
  | 'checking'
  | 'up-to-date'
  | 'available'
  | 'downloading'
  | 'downloaded'
  | 'no-release'
  | 'not-installed'
  | 'error'

export interface UpdateStatus {
  phase: UpdatePhase
  currentVersion: string
  latestVersion: string | null
  progress: number | null
  checkedAt: string | null
  error: string | null
}

export interface PublishedRelease {
  tagName: string
  url: string
  installerUrl: string | null
  publishedAt: string | null
  prerelease: boolean
}

export type RepositoryPhase = 'checking' | 'available' | 'none' | 'error'

export interface RepositoryStatus {
  phase: RepositoryPhase
  latestRelease: PublishedRelease | null
  checkedAt: string | null
  error: string | null
}

export type InstallerDownloadPhase = 'idle' | 'downloading' | 'cancelling' | 'cancelled' | 'downloaded' | 'error'

export interface InstallerDownloadStatus {
  phase: InstallerDownloadPhase
  progress: number | null
  fileName: string | null
  error: string | null
}

export interface InstallerDownloadResult {
  fileName: string | null
  cancelled?: boolean
}

export interface AppStatusSnapshot {
  update: UpdateStatus
  repository: RepositoryStatus
  installerDownload: InstallerDownloadStatus
}
