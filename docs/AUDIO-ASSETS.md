# Audio assets

The «Окоп» ambience uses locally bundled CC0 sound-effect samples. They are included in `src/audio/assets/`, so playback does not require an internet connection. WAV/MP3 source effects are encoded as OGG Vorbis for a smaller application bundle.

| Bundled file | Source asset | Author / collection | License |
| --- | --- | --- | --- |
| `trench-gunfire.ogg` | `gunfire_sfx.wav` from [Random gunfire SFX](https://opengameart.org/content/random-gunfire-sfx) | iamoneabe, OpenGameArt | [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/) |
| `trench-gunshot.ogg` | `snd_gunshot1.wav` from [Various Sound Effects](https://opengameart.org/content/various-sound-effects-0) | Spring Spring, OpenGameArt | [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/) |
| `trench-explosion.ogg` | `dull_explosion.wav` from [Various Sound Effects](https://opengameart.org/content/various-sound-effects-0) | Spring Spring, OpenGameArt | [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/) |
| `trench-explosion-low.ogg` | `low_frequency_explosion_000` from [Sci-Fi Sounds](https://opengameart.org/content/sci-fi-sounds) | Kenney | [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/) |
| `trench-explosion-heavy.ogg` | `Explosion1.mp3` from [Action Game/SHMUP SFX Pack](https://opengameart.org/content/action-gameshmup-sfx-pack), encoded as OGG Vorbis | RUOK, OpenGameArt | [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/) |
| `trench-explosion-distant.ogg` | `Explosion3.mp3` from [Action Game/SHMUP SFX Pack](https://opengameart.org/content/action-gameshmup-sfx-pack), encoded as OGG Vorbis | RUOK, OpenGameArt | [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/) |
| `trench-explosion-low-variant.ogg` | `lowFrequency_explosion_001` from [Sci-Fi Sounds](https://opengameart.org/content/sci-fi-sounds) | Kenney | [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/) |

The «Окоп» scene uses a 40-second stereo wind bed plus a live event scheduler. Every cycle reshuffles five explosion events so each pass includes a close blast, a distant filtered blast, a heavier impact, and a shell whistle followed by an explosion. Levels, timing, stereo position, and playback speed vary; impact and low-frequency samples are layered with delayed reflections. Gunfire and single shots fill the gaps. The whistle is synthesized locally, and the low-frequency recordings are used only as filtered rumble layers. The scene-level control scales the effects independently from the wind bed, while a master limiter protects the combined voice-and-effects output from clipping.

Mirrored asset files and CC0 license records:

- [OpenGameArt CC0 sound effects collection, part 3](https://github.com/zuujis-cc0/opengameart-sound-effect-3)
- [OpenGameArt CC0 sound effects collection, part 6](https://github.com/zuujis-cc0/opengameart-sound-effect-6)
- [OpenGameArt / Kenney sound effects collection](https://github.com/zuujis-cc0/opengameart-kenney-sound-effect)
