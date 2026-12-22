// The two gates that need a real model and real servers: citations and end-to-end latency.
// Runs labelled questions through ragmap_ask exactly as the npm package does, on YOUR Anthropic
// credentials (two model calls per question), against the live third-party servers.
//   tsx scripts/eval-live.ts            10 questions
//   tsx scripts/eval-live.ts --n 38     all of them
// The limits below are provisional: set them from the first real runs.
import fs from 'node:fs/promises';
import { loadCatalog } from '../src/data.ts';
import { localAsk } from '../src/local.ts';
import { ModelSetupError } from '../src/model.ts';

const P95_TOTAL_MS = 30000;
const MAX_UNSUPPORTED = 0.05;
const MAX_ERRORS = 0;

const n = Number(process.argv.includes('--n') ? process.argv[process.argv.indexOf('--n') + 1] : 10);
const ev = JSON.parse(await fs.readFile(new URL('../eval/retrieval.json', import.meta.url), 'utf8')) as { questions: Array<{ slice: string; q: string; accept: string }> };
// Spread across the slices rather than the first n.
const step = Math.max(1, Math.floor(ev.questions.length / n));
// --only "<text>": just the questions containing that text (several, separated by |).
const only = process.argv.includes('--only') ? process.argv[process.argv.indexOf('--only') + 1].split('|').map((t) => t.trim().toLowerCase()).filter(Boolean) : [];
const questions = only.length ? ev.questions.filter((q) => only.some((t) => q.q.toLowerCase().includes(t))) : ev.questions.filter((_, i) => i % step === 0).slice(0, n);
const catalog = await loadCatalog({ bundledPath: new URL('../data/servers.json', import.meta.url) });
const ask = localAsk();
const pct = (xs: number[], p: number) => [...xs].sort((a, b) => a - b)[Math.min(xs.length - 1, Math.floor(xs.length * p))] ?? 0;

const totals: number[] = [];
const stages: Record<string, number[]> = {};
let kept = 0, dropped = 0, answered = 0, noEvidence = 0, errors = 0, rightServerCited = 0, rightServerSearched = 0;
for (const q of questions) {
  try {
    const r = await ask({ question: q.q }, catalog);
    totals.push(r.timings.totalMs);
    for (const [k, v] of Object.entries(r.timings)) (stages[k] ??= []).push(v);
    kept += r.claims.length;
    dropped += r.unsupportedClaimsDropped;
    if (r.insufficient) noEvidence++;
    else answered++;
    const accept = new RegExp(q.accept, 'i');
    const right = (name: string) => { const server = catalog.servers.find((c) => c.name === name); return !!server && accept.test(`${server.name}\t${server.knowledge}\t${server.topics.join(',')}`); };
    const cited = r.sources.some((s) => right(s.server));
    const searched = r.consulted.some((c) => right(c.server));
    if (cited) rightServerCited++;
    if (searched) rightServerSearched++;
    console.log(`${r.insufficient ? 'no answer' : 'answered '} ${String(r.timings.totalMs).padStart(6)} ms  claims ${r.claims.length} dropped ${r.unsupportedClaimsDropped}  servers ok ${r.consulted.filter((c) => c.ok).length}/${r.consulted.length} ${searched ? 'right server searched' : 'RIGHT SERVER NOT SEARCHED'}  ${q.q}`);
    // Why, when there is no answer or the wrong servers were searched.
    if (r.insufficient || !searched || only.length) console.log(`           ${r.reason ?? 'cited: ' + [...new Set(r.sources.map((s) => s.server))].join(', ')} | ${r.consulted.map((c) => `${c.server} ${c.ok ? `${c.calls ?? 0} call(s)` : 'failed'}${c.error ? ` (${c.error.slice(0, 90)})` : ''}`).join('; ')}`);
  } catch (err) {
    if (err instanceof ModelSetupError) {
      console.error(err.message);
      process.exit(2);
    }
    errors++;
    console.log(`ERROR     ${(err as Error).message.slice(0, 120)}  ${q.q}`);
  }
}

const unsupported = kept + dropped ? dropped / (kept + dropped) : 0;
const rows: Array<[boolean | null, string, string]> = [
  [errors <= MAX_ERRORS, 'questions that errored', `${errors}/${questions.length}, limit ${MAX_ERRORS}`],
  [unsupported <= MAX_UNSUPPORTED, 'statements the model could not back', `${dropped}/${kept + dropped} (${(unsupported * 100).toFixed(1)}%), limit ${MAX_UNSUPPORTED * 100}%. These were removed from the answers.`],
  [totals.length ? pct(totals, 0.95) <= P95_TOTAL_MS : false, 'latency p95, whole question', `${pct(totals, 0.95)} ms (p50 ${pct(totals, 0.5)} ms), limit ${P95_TOTAL_MS} ms`],
  [null, 'answered / no evidence', `${answered} / ${noEvidence}`],
  [rightServerSearched >= Math.ceil(questions.length * 0.9), 'questions where a right server was searched', `${rightServerSearched}/${questions.length}, needs ${Math.ceil(questions.length * 0.9)}`],
  [null, 'answers citing a labelled right server', `${rightServerCited}/${answered}`],
  ...Object.entries(stages).filter(([k]) => k !== 'totalMs').map(([k, v]): [null, string, string] => [null, `  ${k} p95`, `${pct(v, 0.95)} ms`])
];
console.log('\n' + rows.map(([ok, name, detail]) => `${ok === null ? '    ' : ok ? 'PASS' : 'FAIL'}  ${name.padEnd(40)} ${detail}`).join('\n'));
process.exit(rows.some(([ok]) => ok === false) ? 1 : 0);
