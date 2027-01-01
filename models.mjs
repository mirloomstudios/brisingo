// The Kokoro voice models (about 350 MB, gitignored). Only the narration of a video needs them, so they are
// downloaded for the first video or voice sample, or with `npx brisingo setup --models`.
import { createWriteStream, existsSync, mkdirSync, renameSync, rmSync, statSync } from 'fs';
import { join } from 'path';
import { Readable } from 'stream';
import { pipeline } from 'stream/promises';

export const SOURCE = {
  base: 'https://github.com/thewh1teagle/kokoro-onnx/releases/download/model-files-v1.0/',
  files: [
    { file: 'kokoro-v1.0.onnx', bytes: 325532387 },
    { file: 'voices-v1.0.bin', bytes: 28214398 },
  ],
};
export const mb = (bytes) => `${(bytes / 1e6).toFixed(0)} MB`;
export const modelDir = (work) => join(work, 'video', 'models');

export const missingModels = (dir, { files } = SOURCE) =>
  files.filter(({ file, bytes }) => !existsSync(join(dir, file)) || statSync(join(dir, file)).size !== bytes);

// Downloads what is missing. Returns one message per file that did not arrive.
export async function downloadModels(dir, source = SOURCE) {
  const failed = [];
  for (const { file, bytes } of missingModels(dir, source)) {
    const path = join(dir, file);
    const part = `${path}.${process.pid}.part`; // two videos may start at the same time
    mkdirSync(dir, { recursive: true });
    console.log(`  downloading ${file} (${mb(bytes)}, once per project) ...`);
    try {
      const res = await fetch(source.base + file);
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      await pipeline(Readable.fromWeb(res.body), createWriteStream(part));
      if (statSync(part).size !== bytes) throw new Error(`size ${statSync(part).size}, expected ${bytes}`);
      renameSync(part, path);
    } catch (e) {
      rmSync(part, { force: true });
      failed.push(`${file}: download failed (${e.message}). Download it by hand from ${source.base}${file} into ${dir}`);
    }
  }
  return failed;
}
