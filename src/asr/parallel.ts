// SPDX-License-Identifier: GPL-3.0-or-later
import type { Word } from './offlineAsr';

const RATE = 16000;

/** برش صوت به تکه‌های ۲۰ تا ۳۵ ثانیه، در ساکت‌ترین نقطه تا کلمه‌ای نصف نشود. */
export function splitAtQuiet(pcm: Float32Array) {
  const parts: { start: number; end: number }[] = [];
  let start = 0;
  while (pcm.length - start > 35 * RATE) {
    let best = start + 30 * RATE;
    let min = Infinity;
    for (let i = start + 20 * RATE; i < start + 35 * RATE; i += RATE / 20) {
      let e = 0;
      for (let k = i; k < i + RATE / 5; k++) e += pcm[k] * pcm[k];
      if (e < min) { min = e; best = i + RATE / 10; }
    }
    parts.push({ start, end: best });
    start = best;
  }
  parts.push({ start, end: pcm.length });
  return parts;
}

/** تکه‌ها را با چند اجراکنندهٔ هم‌زمان پردازش و زمان کلمه‌ها را جابه‌جا می‌کند. */
export async function runParallel(
  pcm: Float32Array,
  runners: ((part: Float32Array) => Promise<Word[]>)[],
  onProgress: (ratio: number) => void,
) {
  const parts = splitAtQuiet(pcm);
  const results: Word[][] = [];
  let next = 0;
  let done = 0;
  await Promise.all(runners.map(async (run) => {
    while (next < parts.length) {
      const i = next++;
      const { start, end } = parts[i];
      const words = await run(pcm.slice(start, end));
      results[i] = words.map((w) => ({ ...w, start: w.start + start / RATE, end: w.end + start / RATE }));
      onProgress((done += end - start) / pcm.length);
    }
  }));
  return results.flat();
}
