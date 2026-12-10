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
