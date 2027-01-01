"""Offline TTS with Kokoro-82M (Apache-2.0) via kokoro-onnx (MIT).
Usage: python tts-kokoro.py jobs.json <voice e.g. bm_george> <rate e.g. -5%> <models dir> [<lang, default en-gb>]
The models (kokoro-v1.0.onnx, voices-v1.0.bin) live in <work>/video/models/ (git-ignored); `brisingo video` downloads them the first time from
https://github.com/thewh1teagle/kokoro-onnx/releases/tag/model-files-v1.0
"""
import json, os, sys
import soundfile as sf
from kokoro_onnx import Kokoro

models = sys.argv[4]
lang = sys.argv[5] if len(sys.argv) > 5 else "en-gb"
jobs = json.load(open(sys.argv[1], encoding="utf-8"))
voice = sys.argv[2]
speed = 1 + float(sys.argv[3].rstrip("%")) / 100
k = Kokoro(os.path.join(models, "kokoro-v1.0.onnx"), os.path.join(models, "voices-v1.0.bin"))
for j in jobs:
    audio, sr = k.create(j["text"], voice=voice, speed=speed, lang=lang)
    sf.write(j["out"], audio, sr)
    print("ok", j["out"], flush=True)
