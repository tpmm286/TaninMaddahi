// SPDX-License-Identifier: GPL-3.0-or-later
const ctx: any = self;
const gunzip = async (url: string) => {
  const r = await fetch(url);
  if (!r.ok) throw new Error('فایل مدل آفلاین در برنامه نیست: ' + url);
  const s = r.body!.pipeThrough(new (ctx as any).DecompressionStream('gzip'));
  return new Uint8Array(await new Response(s).arrayBuffer());
};
ctx.onmessage = async (e: MessageEvent) => {
  const { pcm, base } = e.data as { pcm: Float32Array; base: string };
  try {
    const module = await WebAssembly.compile(await (await fetch(base + 'tinyasr.wasm')).arrayBuffer());
    const imports: any = {};
    for (const i of WebAssembly.Module.imports(module)) (imports[i.module] ||= {})[i.name] = () => 0;
    const x: any = (await WebAssembly.instantiate(module, imports)).exports;
    const put = (b: Uint8Array) => {
      const p = x.tm_alloc(b.length) >>> 0;
      new Uint8Array(x.memory.buffer, p, b.length).set(b);
      return p;
    };
    const str = (p: number) => {
      const m = new Uint8Array(x.memory.buffer);
      let end = p;
      while (m[end]) end++;
      return new TextDecoder().decode(m.slice(p, end));
    };
    const asr = await gunzip(base + 'model.bin');
    const vad = await gunzip(base + 'vad.bin');
    const a = put(asr), v = put(vad), err = put(new Uint8Array(512));
    const models = x.tinyasr_load(a, asr.length, v, vad.length, err, 512);
    if (!models) throw new Error(str(err));
    if (x.tinyasr_version() !== 10) throw new Error('نسخهٔ TinyASR ناسازگار است: ' + x.tinyasr_version());
    // API نسخهٔ ۱۰: (مدل، یک زبان، beam، بافر خطا، طول) و صوت تکه‌تکه داده می‌شود
    const file = x.tinyasr_file_new(models, put(new TextEncoder().encode('fa\0')), 4, err, 512);
    if (!file) throw new Error(str(err >>> 0));
    const words: any[] = [];
    const drain = () => {
      for (let p = x.tinyasr_file_next(file); p; p = x.tinyasr_file_next(file)) {
        words.push(...JSON.parse(str(p >>> 0)));
      }
    };
    const CHUNK = 16000; // یک ثانیه
    const buf = x.tm_alloc(CHUNK * 4) >>> 0;
    for (let off = 0; off < pcm.length; off += CHUNK) {
      const part = pcm.subarray(off, off + CHUNK);
      new Float32Array(x.memory.buffer, buf, part.length).set(part);
      x.tinyasr_file_push(file, buf, part.length);
      drain();
      ctx.postMessage({ progress: Math.min(1, (off + part.length) / pcm.length) });
    }
    x.tinyasr_file_finish(file);
    drain();
    ctx.postMessage({ words });
  } catch (err: any) {
    ctx.postMessage({ error: String(err?.message || err) });
  }
};
