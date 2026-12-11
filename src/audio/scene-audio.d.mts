export type SceneAmbience = 'tank' | 'trench'

export interface SceneSamples {
  left: Float32Array
  right: Float32Array
  durationSeconds: number
}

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
