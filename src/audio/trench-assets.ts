import trenchExplosionUrl from './assets/trench-explosion.ogg?inline'
import trenchExplosionDistantUrl from './assets/trench-explosion-distant.ogg?inline'
import trenchExplosionHeavyUrl from './assets/trench-explosion-heavy.ogg?inline'
import trenchExplosionLowUrl from './assets/trench-explosion-low.ogg?inline'
import trenchExplosionLowVariantUrl from './assets/trench-explosion-low-variant.ogg?inline'
import trenchGunfireUrl from './assets/trench-gunfire.ogg?inline'
import trenchGunshotUrl from './assets/trench-gunshot.ogg?inline'

export const trenchExplosionProfiles = [
  {
    kind: 'near',
    impactUrl: trenchExplosionHeavyUrl,
    rumbleUrl: trenchExplosionLowUrl,
    impactPeak: 0.62,
    impactLowpassHz: 4_200,
    rumblePeak: 0.25,
    rumbleLowpassHz: 620,
    echoDelaySeconds: 0.28,
    echoGain: 0.16,
  },
  {
    kind: 'distant',
    impactUrl: trenchExplosionDistantUrl,
    rumbleUrl: trenchExplosionLowVariantUrl,
    impactPeak: 0.25,
    impactLowpassHz: 1_250,
    rumblePeak: 0.2,
    rumbleLowpassHz: 360,
    echoDelaySeconds: 0.72,
    echoGain: 0.42,
  },
  {
    kind: 'heavy',
    impactUrl: trenchExplosionUrl,
    rumbleUrl: trenchExplosionLowUrl,
    impactPeak: 0.49,
    impactLowpassHz: 2_350,
    rumblePeak: 0.23,
    rumbleLowpassHz: 540,
    echoDelaySeconds: 0.44,
    echoGain: 0.25,
  },
  {
    kind: 'whistling',
    impactUrl: trenchExplosionHeavyUrl,
    rumbleUrl: trenchExplosionLowVariantUrl,
    impactPeak: 0.57,
    impactLowpassHz: 3_600,
    rumblePeak: 0.24,
    rumbleLowpassHz: 580,
    echoDelaySeconds: 0.34,
    echoGain: 0.22,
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
