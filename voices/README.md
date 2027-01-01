# Narration voices

The video lab uses Kokoro-82M, an offline text-to-speech model (Apache-2.0). It runs on your machine, needs no account, and its output may be published. Each voice is one id such as `bf_emma`:

- first letter: the accent, `a` American English, `b` British English (other letters are other languages: `e` Spanish, `f` French, `h` Hindi, `i` Italian, `j` Japanese, `p` Brazilian Portuguese, `z` Mandarin);
- second letter: `f` female or `m` male;
- after the underscore: a name.

Every voice below reads the same sentence. Click a name to play it on GitHub, or clone the repo and open the file. The list is the top two or three per accent and gender by grade; the other voices have the same or a lower grade and are left out.

> Welcome. In this short video we look at how it works, step by step, and why it matters.

## The grade

The Kokoro authors give each voice an overall grade from A to F in their [VOICES.md](https://huggingface.co/hexgrad/Kokoro-82M/blob/main/VOICES.md). It estimates the quality and the amount of the audio the voice was trained on: a clean reference recording, text that matches the audio and more hours of training give a higher grade. It does not measure how pleasant a voice is, so judge that by ear. In practice a higher grade means fewer glitches, odd pauses and mispronounced words, which matters most in long explanations.

The authors also note that voices work best on passages of about 100 to 200 tokens (one to three sentences), are weaker on very short lines and tend to rush on very long ones. The tables below show the grades on the model card on 2026-12-02; they may change with new model versions.

## British English (`en-gb`)

| Voice | Gender | Grade | Sample |
|---|---|---|---|
| `bf_emma` | female | B- | [bf_emma.mp3](bf_emma.mp3) |
| `bf_isabella` | female | C | [bf_isabella.mp3](bf_isabella.mp3) |
| `bm_fable` | male | C | [bm_fable.mp3](bm_fable.mp3) |
| `bm_george` | male | C | [bm_george.mp3](bm_george.mp3) |
| `bm_lewis` | male | D+ | [bm_lewis.mp3](bm_lewis.mp3) |

## American English (`en-us`)

| Voice | Gender | Grade | Sample |
|---|---|---|---|
| `af_heart` | female | A | [af_heart.mp3](af_heart.mp3) |
| `af_bella` | female | A- | [af_bella.mp3](af_bella.mp3) |
| `af_nicole` | female | B- | [af_nicole.mp3](af_nicole.mp3) |
| `am_fenrir` | male | C+ | [am_fenrir.mp3](am_fenrir.mp3) |
| `am_michael` | male | C+ | [am_michael.mp3](am_michael.mp3) |
| `am_puck` | male | C+ | [am_puck.mp3](am_puck.mp3) |

The male voices grade lower than the female ones, in both accents. Samples for the other voices and languages are not included; their grades are mostly C or D (French `ff_siwis` is B-). Hear any voice with your own text:

```
npx brisingo setup                                   # once: the Python packages; the first --try downloads the voices
npx brisingo voices                                  # every voice, by language
npx brisingo voices --try bf_emma --text "Your own sentence."
npx brisingo voices --set bf_emma --rate -5%         # a negative rate is slower
```

`--try` writes a wav file to `labs/video/out/voices/` and prints the path. The samples here were made at normal speed (rate 0%) with `make-samples.py`, which maintainers run again when the model changes.
