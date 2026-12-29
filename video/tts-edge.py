"""Synthesise a JSON list of {text, out} jobs with edge-tts. Usage: tts-edge.py jobs.json voice rate"""
import asyncio, json, os, sys
import edge_tts

jobs = json.load(open(sys.argv[1], encoding="utf-8"))
voice, rate = sys.argv[2], sys.argv[3]

async def one(job):
    for attempt in range(6):
        try:
            await edge_tts.Communicate(job["text"], voice, rate=rate).save(job["out"])
            if os.path.getsize(job["out"]) > 0:
                return
        except Exception as e:  # the service drops connections now and then
            print("retry", attempt, type(e).__name__, file=sys.stderr)
        await asyncio.sleep(1.5 * (attempt + 1))
    raise SystemExit("failed: " + job["text"][:60])

async def main():
    for job in jobs:
        await one(job)

asyncio.run(main())
