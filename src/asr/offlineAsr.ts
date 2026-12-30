// SPDX-License-Identifier: GPL-3.0-or-later
import { hasNative, transcribeNative } from './nativeAsr';
import { runParallel } from './parallel';
import AsrWorker from './asr.worker?worker';

export interface Word { text: string; start: number; end: number }

/**
 * تقسیم کلمه‌ها به مصراع: به‌جای شکستن با هر مکث، بهترین برش‌ها برای کل متن انتخاب می‌شوند
 * (طول حدود ۶ کلمه، ترجیحاً روی مکث بلندتر). مکث بیش از ۵ ثانیه همیشه برش است.
 */
export function wordsToLines(all: Word[]) {
  const w = all.filter((x) => x.text.trim());
  const best = [0];
  const from = [0];
  for (let j = 1; j <= w.length; j++) {
    best[j] = Infinity;
    for (let i = j - 1; i >= 0 && j - i <= 10; i--) {
      if (i < j - 1 && w[i + 1].start - w[i].end > 5) break;
      const gap = j < w.length ? w[j].start - w[j - 1].end : 5;
      const n = j - i;
      const cost = best[i] + (n - 6) ** 2 - 4 * Math.min(gap, 3) - (/[.!؟?،,]$/.test(w[j - 1].text) ? 2 : 0) + 8;
      if (cost < best[j]) { best[j] = cost; from[j] = i; }
    }
  }
  const lines: { text: string; startTime: number; endTime: number }[] = [];
  for (let j = w.length; j > 0; j = from[j]) {
    const part = w.slice(from[j], j);
    lines.unshift({ text: part.map((c) => c.text.trim()).join(' '), startTime: part[0].start, endTime: part[part.length - 1].end });
  }
  return lines;
}

export async function transcribeOffline(audio: ArrayBuffer, onProgress: (m: string) => void) {
  onProgress('آماده‌سازی صوت روی گوشی...');
  const ac = new AudioContext();
  const src = await ac.decodeAudioData(audio);
  await ac.close();
  const off = new OfflineAudioContext(1, Math.ceil(src.duration * 16000), 16000);
  const node = off.createBufferSource();
  node.buffer = src;
  node.connect(off.destination);
  node.start();
  const pcm = (await off.startRendering()).getChannelData(0).slice();
  if (hasNative()) {
    try {
      return wordsToLines(await transcribeNative(pcm, onProgress));
    } catch (e) {
      console.warn('native ASR failed, using WebAssembly', e);
    }
  }
  if (!(window as any).DecompressionStream) throw new Error('برای حالت آفلاین، WebView گوشی را به‌روز کنید.');
  onProgress('بارگذاری مدل آفلاین...');
  // هر worker مدل خودش را دارد؛ روی گوشی کم‌حافظه حداکثر دو تا
  const count = Math.max(1, Math.min((navigator as any).deviceMemory > 4 ? 4 : 2, (navigator.hardwareConcurrency || 2) - 1));
  const workers = Array.from({ length: count }, () => new AsrWorker());
  const base = new URL('asr/', document.baseURI).href;
  const runners = workers.map((worker) => (part: Float32Array) =>
    new Promise<Word[]>((resolve, reject) => {
      worker.onerror = (e) => reject(new Error(e.message));
      worker.onmessage = ({ data }) => (data.error ? reject(new Error(data.error)) : resolve(data.words));
      worker.postMessage({ pcm: part, base }, [part.buffer]);
    }));
  try {
    return wordsToLines(await runParallel(pcm, runners, (p) => onProgress(`تشخیص گفتار آفلاین ×${count}: ${Math.round(p * 100)}٪`)));
  } finally {
    workers.forEach((w) => w.terminate());
  }
}
