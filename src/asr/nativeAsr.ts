// SPDX-License-Identifier: GPL-3.0-or-later
import { Capacitor, registerPlugin } from '@capacitor/core';
import type { Word } from './offlineAsr';
import { runParallel } from './parallel';

const Native = registerPlugin<any>('NativeAsr');
export const hasNative = () => Capacitor.isPluginAvailable('NativeAsr');

async function runPart(pcm: Float32Array): Promise<Word[]> {
  const i16 = Int16Array.from(pcm, (v) => Math.max(-32768, Math.min(32767, v * 32768)));
  const bytes = new Uint8Array(i16.buffer);
  let bin = '';
  for (let i = 0; i < bytes.length; i += 32768) bin += String.fromCharCode(...bytes.subarray(i, i + 32768));
  const r = await Native.run({ pcm: btoa(bin) });
  return (JSON.parse(r.words) as Word[][]).flat();
}

export async function transcribeNative(pcm: Float32Array, onProgress: (m: string) => void) {
  const { threads } = await Native.start();
  try {
    return await runParallel(pcm, Array(threads).fill(runPart), (p) =>
      onProgress(`تشخیص گفتار (موتور بومی ×${threads}): ${Math.round(p * 100)}٪`));
  } finally {
    await Native.stop();
  }
}
