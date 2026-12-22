// Build step for the hosted endpoint: puts the embedding model's files in models/ so the function
// ships them and never downloads at request time. Loading it once is also the check that it works.
import { env, pipeline } from '@huggingface/transformers';

env.cacheDir = new URL('../models/', import.meta.url).pathname;
const started = Date.now();
const run = await pipeline('feature-extraction', 'Xenova/multilingual-e5-small', { dtype: 'q8' });
const out = await run(['query: test'], { pooling: 'mean', normalize: true });
console.log(`embedding model ready in models/ (${out.dims[1]} dimensions, ${((Date.now() - started) / 1000).toFixed(1)}s)`);
