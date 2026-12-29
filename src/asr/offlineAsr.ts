// SPDX-License-Identifier: GPL-3.0-or-later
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
  if (!(window as any).DecompressionStream) throw new Error('برای حالت آفلاین، WebView گوشی را به‌روز کنید.');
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
  const worker = new AsrWorker();
  try {
    onProgress('بارگذاری مدل آفلاین...');
    const words = await new Promise<Word[]>((resolve, reject) => {
      worker.onerror = (e) => reject(new Error(e.message));
      worker.onmessage = ({ data }) => {
        if (data.error) reject(new Error(data.error));
        else if (data.words) resolve(data.words);
        else onProgress(`تشخیص گفتار آفلاین: ${Math.round(data.progress * 100)}٪`);
      };
      worker.postMessage({ pcm, base: new URL('asr/', document.baseURI).href }, [pcm.buffer]);
    });
    return wordsToLines(words);
  } finally {
    worker.terminate();
  }
}
