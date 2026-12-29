"""Maintainer script: writes one short mp3 sample per recommended Kokoro voice into the voices/ folder of the package repo.
Usage: <labs venv python> voices/make-samples.py <models dir> [<out dir, default: this folder>]
The models are the ones `brisingo setup` downloads (kokoro-v1.0.onnx, voices-v1.0.bin).
"""
import os, subprocess, sys, tempfile
import imageio_ffmpeg
import soundfile as sf
from kokoro_onnx import Kokoro

TEXT = "Welcome. In this short video we look at how it works, step by step, and why it matters."
LANG = {"a": "en-us", "b": "en-gb"}
# Best graded voices per accent and gender (see voices/README.md).
VOICES = ["bf_emma", "bf_isabella", "bm_fable", "bm_george", "bm_lewis",
          "af_heart", "af_bella", "af_nicole", "am_fenrir", "am_michael", "am_puck"]

models = sys.argv[1]
out = sys.argv[2] if len(sys.argv) > 2 else os.path.dirname(os.path.abspath(__file__))
ffmpeg = imageio_ffmpeg.get_ffmpeg_exe()
k = Kokoro(os.path.join(models, "kokoro-v1.0.onnx"), os.path.join(models, "voices-v1.0.bin"))
for v in VOICES:
    audio, sr = k.create(TEXT, voice=v, speed=1.0, lang=LANG[v[0]])
    with tempfile.TemporaryDirectory() as tmp:
        wav = os.path.join(tmp, f"{v}.wav")
        sf.write(wav, audio, sr)
        subprocess.run([ffmpeg, "-y", "-loglevel", "error", "-i", wav, "-ac", "1", "-b:a", "48k", os.path.join(out, f"{v}.mp3")], check=True)
    print("ok", v, flush=True)
