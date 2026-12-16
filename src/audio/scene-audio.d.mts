export type SceneAmbience = 'tank' | 'trench'
export type TrenchEventKind = 'gunfire' | 'volley' | 'explosion'

export interface SceneSamples {
  left: Float32Array
  right: Float32Array
  durationSeconds: number
}

export interface TrenchEvent {
  kind: TrenchEventKind
  startSeconds: number
  variant: number
  gain: number
  pan: number
  playbackRate: number
  shotCount?: number
  cadenceSeconds?: number
}

export interface ShellWhistleSamples {
  samples: Float32Array
  durationSeconds: number
}

export const TRENCH_SCENE_DURATION_SECONDS: number

export function createTrenchEventSchedule(random?: () => number): TrenchEvent[]

export function createShellWhistleSamples(sampleRate: number, random?: () => number): ShellWhistleSamples

export function createSceneSamples(
  sampleRate: number,
  scene: SceneAmbience,
  random?: () => number,
): SceneSamples

export function mixSceneClip(
  destination: Pick<SceneSamples, 'left' | 'right'>,
  clip: { left: Float32Array; right?: Float32Array; sampleRate?: number },
  options: {
    targetSampleRate: number
    startSeconds?: number
    gain?: number
    pan?: number
    lowpassHz?: number
  },
): Pick<SceneSamples, 'left' | 'right'>
