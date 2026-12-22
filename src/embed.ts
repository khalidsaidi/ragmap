// Turns text into vectors on this machine, with no key and no API: a small multilingual model run by
// @huggingface/transformers. That package is large and optional. Without it, ranking falls back to words.
import os from 'node:os';
import path from 'node:path';

export const EMBED_MODEL = 'Xenova/multilingual-e5-small';
export const EMBED_DIMS = 384;

export interface Embedder {
  /** False when the optional package or the model can't be loaded. Never throws. */
  ready(): Promise<boolean>;
  /** One unit-length vector per text. The model wants "query: " or "passage: " in front of each. */
  embed(texts: string[]): Promise<Float32Array[]>;
}

export const modelCacheDir = () => path.join(process.env.XDG_CACHE_HOME || path.join(os.homedir(), '.cache'), 'ragmap', 'models');

export type EmbedderOptions = {
  /** Where the model files are kept. */
  cacheDir?: string;
  /** False: use only model files already in cacheDir, never the network. */
  remote?: boolean;
  /** How to load @huggingface/transformers. A server passes a plain import so its bundler ships the package. */
  load?: () => Promise<unknown>;
  onLoadError?: (err: unknown) => void;
};

export function localEmbedder(opts: EmbedderOptions = {}): Embedder {
  let extractor: Promise<((texts: string[], o: object) => Promise<{ data: Float32Array; dims: number[] }>) | null> | undefined;
  function load() {
    return (extractor ??= (async () => {
      try {
        // A variable, so the package is looked up when this runs and not when the code is built.
        const name = '@huggingface/transformers';
        const lib: any = await (opts.load ? opts.load() : import(name));
        lib.env.cacheDir = opts.cacheDir ?? modelCacheDir();
        if (opts.remote === false) lib.env.allowRemoteModels = false;
        // The first run downloads the model (about 130 MB) from huggingface.co and keeps it.
        return await lib.pipeline('feature-extraction', EMBED_MODEL, { dtype: 'q8' });
      } catch (err) {
        opts.onLoadError?.(err);
        return null;
      }
    })());
  }
  return {
    ready: async () => (await load()) !== null,
    async embed(texts) {
      const run = await load();
      if (!run) throw new Error('no embedding model');
      const out: Float32Array[] = [];
      for (let i = 0; i < texts.length; i += 32) {
        const batch = await run(texts.slice(i, i + 32), { pooling: 'mean', normalize: true });
        const dims = batch.dims[1];
        for (let r = 0; r < batch.dims[0]; r++) out.push(batch.data.slice(r * dims, (r + 1) * dims));
      }
      return out;
    }
  };
}
