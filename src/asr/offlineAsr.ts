// SPDX-License-Identifier: GPL-3.0-or-later
import AsrWorker from './asr.worker?worker';

export interface Word { text: string; start: number; end: number }

/** کلمه‌ها را بر اساس مکث، علامت پایان جمله یا طول، به مصراع تبدیل می‌کند. */
export function wordsToLines(words: Word[]) {
  const lines: { text: string; startTime: number; endTime: number }[] = [];
  let cur: Word[] = [];
  words.forEach((w, i) => {
    if (w.text.trim()) cur.push(w);
    const next = words[i + 1];
    if (cur.length && (!next || next.start - w.end > 0.6 || /[.!؟?]$/.test(w.text) || cur.length >= 8)) {
      lines.push({ text: cur.map((c) => c.text.trim()).join(' '), startTime: cur[0].start, endTime: cur[cur.length - 1].end });
      cur = [];
    }
  });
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
