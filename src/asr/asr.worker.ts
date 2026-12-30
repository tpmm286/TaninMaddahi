// SPDX-License-Identifier: GPL-3.0-or-later
const ctx: any = self;
const gunzip = async (url: string) => {
  const r = await fetch(url);
  if (!r.ok) throw new Error('فایل مدل آفلاین در برنامه نیست: ' + url);
  const s = r.body!.pipeThrough(new (ctx as any).DecompressionStream('gzip'));
  return new Uint8Array(await new Response(s).arrayBuffer());
};
async function load(base: string) {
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
    return { x, put, str, models, err };
}
let engine: ReturnType<typeof load>;

ctx.onmessage = async (e: MessageEvent) => {
  const { pcm, base } = e.data as { pcm: Float32Array; base: string };
  try {
    const { x, put, str, models, err } = await (engine ||= load(base));
    const lang = put(new TextEncoder().encode('fa\0'));
    const file = x.tinyasr_file_new(models, lang, 4, err, 512);
    if (!file) throw new Error(str(err >>> 0));
    const size = pcm.length * 4;
    const buf = x.tm_alloc(size) >>> 0;
    new Float32Array(x.memory.buffer, buf, pcm.length).set(pcm);
    x.tinyasr_file_push(file, buf, pcm.length);
    x.tinyasr_file_finish(file);
    const words: any[] = [];
    for (let p = x.tinyasr_file_next(file); p; p = x.tinyasr_file_next(file)) {
      words.push(...JSON.parse(str(p >>> 0)));
    }
    x.tinyasr_file_free(file);
    x.tm_free(buf, size);
    x.tm_free(lang, 3);
    ctx.postMessage({ words });
  } catch (err: any) {
    ctx.postMessage({ error: String(err?.message || err) });
  }
};
