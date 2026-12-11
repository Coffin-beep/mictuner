# Audio assets

The «Окоп» ambience uses locally bundled CC0 sound-effect samples. They are included in `src/audio/assets/`, so playback does not require an internet connection. The source WAV files were encoded as high-quality OGG Vorbis for a smaller application bundle.

| Bundled file | Source asset | Author / collection | License |
| --- | --- | --- | --- |
| `trench-gunfire.ogg` | `gunfire_sfx.wav` from [Random gunfire SFX](https://opengameart.org/content/random-gunfire-sfx) | iamoneabe, OpenGameArt | [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/) |
| `trench-gunshot.ogg` | `snd_gunshot1.wav` from [Various Sound Effects](https://opengameart.org/content/various-sound-effects-0) | Spring Spring, OpenGameArt | [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/) |
| `trench-explosion.ogg` | `dull_explosion.wav` from [Various Sound Effects](https://opengameart.org/content/various-sound-effects-0) | Spring Spring, OpenGameArt | [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/) |
| `trench-explosion-low.ogg` | `low_frequency_explosion_000` from [Sci-Fi Sounds](https://opengameart.org/content/sci-fi-sounds) | Kenney | [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/) |

The low-frequency sci-fi effect is used only as a filtered low-end rumble layer under a distant blast. The gunfire, single gunshot and explosion samples are attenuated, filtered and spatially panned when the scene buffer is prepared.

Mirrored asset files and CC0 license records:

- [OpenGameArt CC0 sound effects collection, part 3](https://github.com/zuujis-cc0/opengameart-sound-effect-3)
- [OpenGameArt CC0 sound effects collection, part 6](https://github.com/zuujis-cc0/opengameart-sound-effect-6)
- [OpenGameArt / Kenney sound effects collection](https://github.com/zuujis-cc0/opengameart-kenney-sound-effect)
