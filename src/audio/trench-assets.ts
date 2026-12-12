import trenchExplosionUrl from './assets/trench-explosion.ogg?inline'
import trenchExplosionDistantUrl from './assets/trench-explosion-distant.ogg?inline'
import trenchExplosionHeavyUrl from './assets/trench-explosion-heavy.ogg?inline'
import trenchExplosionLowUrl from './assets/trench-explosion-low.ogg?inline'
import trenchExplosionLowVariantUrl from './assets/trench-explosion-low-variant.ogg?inline'
import trenchGunfireUrl from './assets/trench-gunfire.ogg?inline'
import trenchGunshotUrl from './assets/trench-gunshot.ogg?inline'

export const trenchExplosionProfiles = [
  {
    impactUrl: trenchExplosionHeavyUrl,
    rumbleUrl: trenchExplosionLowUrl,
    impactGain: 0.16,
    impactLowpassHz: 2_250,
    rumbleGain: 0.18,
    rumbleLowpassHz: 560,
    echoDelaySeconds: 0.36,
    echoGain: 0.24,
  },
  {
    impactUrl: trenchExplosionDistantUrl,
    rumbleUrl: trenchExplosionLowVariantUrl,
    impactGain: 0.12,
    impactLowpassHz: 1_550,
    rumbleGain: 0.21,
    rumbleLowpassHz: 430,
    echoDelaySeconds: 0.58,
    echoGain: 0.3,
  },
  {
    impactUrl: trenchExplosionUrl,
    rumbleUrl: trenchExplosionLowUrl,
    impactGain: 0.17,
    impactLowpassHz: 1_850,
    rumbleGain: 0.16,
    rumbleLowpassHz: 620,
    echoDelaySeconds: 0.46,
    echoGain: 0.26,
  },
] as const

export const trenchEventUrls = [
  trenchGunfireUrl,
  trenchGunshotUrl,
  trenchExplosionUrl,
  trenchExplosionDistantUrl,
  trenchExplosionHeavyUrl,
  trenchExplosionLowUrl,
  trenchExplosionLowVariantUrl,
]

export const trenchGunfireAssetUrl = trenchGunfireUrl
export const trenchGunshotAssetUrl = trenchGunshotUrl
