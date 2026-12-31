// SPDX-License-Identifier: GPL-3.0-or-later
import { Capacitor, registerPlugin } from '@capacitor/core';

const Native = registerPlugin<any>('NativeAsr');

/** هنگام پخش، سرویس پیش‌زمینه را روشن نگه می‌دارد تا اندروید صدا را قطع نکند. */
export function keepAliveWhilePlaying(audio: HTMLAudioElement) {
  if (!Capacitor.isPluginAvailable('NativeAsr')) return;
  const set = (on: boolean) => Native.playing({ on }).catch(() => {});
  audio.addEventListener('playing', () => set(true));
  // در حالت تکرار رویداد ended نمی‌آید
  for (const e of ['pause', 'ended', 'error']) audio.addEventListener(e, () => set(false));
}
