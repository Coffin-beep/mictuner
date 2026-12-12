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

The «Окоп» scene now uses a 40-second stereo ambience loop. Its four explosion events are layered from changing impact and low-frequency samples, distance-filtered, panned, and given soft delayed reflections; event timing and stereo positions vary each time the audio engine connects. Gunfire and single shots fill the gaps. The low-frequency samples are used only as filtered rumble layers under the blasts.

Mirrored asset files and CC0 license records:

- [OpenGameArt CC0 sound effects collection, part 3](https://github.com/zuujis-cc0/opengameart-sound-effect-3)
- [OpenGameArt CC0 sound effects collection, part 6](https://github.com/zuujis-cc0/opengameart-sound-effect-6)
- [OpenGameArt / Kenney sound effects collection](https://github.com/zuujis-cc0/opengameart-kenney-sound-effect)
