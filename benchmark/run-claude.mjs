// Runs a Claude model on the benchmark through the Message Batches API (half price) and writes
// predictions that score.py reads.
//
//   node benchmark/run-claude.mjs [--model claude-opus-5-6] [--effort low] [--limit N] [--dir data/release/benchmark]
//   [--sets cloze,diacritics,cloze_hard,diacritics_hard]   (all four by default; --limit is per set)
//   node benchmark/run-claude.mjs --resume <batch id>
//
// Credentials: `ant auth login` or ANTHROPIC_API_KEY. Writes <dir>/runs/<model>-<effort>/
// {batch.json, <set>.predictions.jsonl, <set>.scores.json, raw.jsonl, scores.json}.
import Anthropic from '@anthropic-ai/sdk';
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const args = process.argv.slice(2);
const opt = (name, fallback) => {
	const i = args.indexOf(`--${name}`);
	return i >= 0 ? args[i + 1] : fallback;
};
const dir = opt('dir', join(here, '..', 'data', 'release', 'benchmark'));
const limit = Number(opt('limit', 0)) || Infinity;
const resume = opt('resume');
// A set's ids start with its prefix and a dash: cloze-0001, clozeh-0001, diac-0001, diach-0001.
const PREFIX = { cloze: 'cloze', cloze_hard: 'clozeh', diacritics: 'diac', diacritics_hard: 'diach' };
const taskOf = (set) => (set.startsWith('cloze') ? 'cloze' : 'diacritics');
const setOf = (id) => Object.keys(PREFIX).find((s) => id.startsWith(`${PREFIX[s]}-`));

const read = (p) => readFileSync(p, 'utf8').split('\n').filter(Boolean).map((l) => JSON.parse(l));

const CLOZE_PROMPT = (it) => `Below is an Azerbaijani sentence with one word replaced by ___. Choose the option that fits.

Sentence: ${it.sentence}

Options:
${it.options.map((o, i) => `${i}. ${o}`).join('\n')}

Answer with the number of the option.`;

const DIAC_PROMPT = (it) => `The Azerbaijani text below was typed without the letters ə ı ö ü ş ç ğ (and capitals Ə İ Ö Ü Ş Ç Ğ): each was replaced by e i o u s c g, or I for İ. Put the right letters back. Change nothing else: keep every word, space, punctuation mark and capital as it is.

Text: ${it.input}`;

const schema = (props) => ({
	type: 'json_schema',
	schema: { type: 'object', properties: props, required: Object.keys(props), additionalProperties: false },
});

function requests(model, effort, sets) {
	const base = { model, max_tokens: 16000, output_config: { effort } };
	return sets.flatMap((set) => {
		const cloze = taskOf(set) === 'cloze';
		const format = schema(cloze ? { answer: { type: 'integer' } } : { output: { type: 'string' } });
		return read(join(dir, `${set}.jsonl`)).slice(0, limit).map((it) => ({
			custom_id: it.id,
			params: {
				...base,
				output_config: { ...base.output_config, format },
				messages: [{ role: 'user', content: cloze ? CLOZE_PROMPT(it) : DIAC_PROMPT(it) }],
			},
		}));
	});
}

const client = new Anthropic();
let batchId = resume;
let outDir;
let sets;

if (!batchId) {
	const model = opt('model', 'claude-opus-5-6');
	const effort = opt('effort', 'low');
	outDir = join(dir, 'runs', `${model}-${effort}`);
	mkdirSync(outDir, { recursive: true });
	sets = opt('sets', Object.keys(PREFIX).join(',')).split(',');
	for (const s of sets) if (!PREFIX[s]) throw new Error(`unknown set ${s}`);
	const reqs = requests(model, effort, sets);
	const batch = await client.messages.batches.create({ requests: reqs });
	batchId = batch.id;
	writeFileSync(join(outDir, 'batch.json'), JSON.stringify({ id: batchId, model, effort, sets, requests: reqs.length, created: new Date().toISOString() }, null, '\t'));
	console.log(`batch ${batchId}: ${reqs.length} requests (${model}, effort ${effort})`);
} else {
	const runs = join(dir, 'runs');
	const { readdirSync } = await import('node:fs');
	const match = existsSync(runs) && readdirSync(runs).find((d) => {
		const f = join(runs, d, 'batch.json');
		return existsSync(f) && JSON.parse(readFileSync(f, 'utf8')).id === batchId;
	});
	if (!match) throw new Error(`no run folder holds batch ${batchId}`);
	outDir = join(runs, match);
	sets = JSON.parse(readFileSync(join(outDir, 'batch.json'), 'utf8')).sets ?? ['cloze', 'diacritics'];
}

let batch;
for (;;) {
	batch = await client.messages.batches.retrieve(batchId);
	if (batch.processing_status === 'ended') break;
	const c = batch.request_counts;
	console.log(`${new Date().toISOString().slice(11, 19)} ${batch.processing_status}: ${c.processing} processing, ${c.succeeded} done, ${c.errored} errored`);
	await new Promise((r) => setTimeout(r, 60_000));
}

const preds = Object.fromEntries(sets.map((s) => [s, []]));
const raw = [];
const usage = { input_tokens: 0, output_tokens: 0 };
const problems = { errored: 0, expired: 0, canceled: 0, refusal: 0, max_tokens: 0, unparsed: 0 };
for await (const r of await client.messages.batches.results(batchId)) {
	const set = setOf(r.custom_id);
	if (r.result.type !== 'succeeded') {
		problems[r.result.type]++;
		raw.push({ id: r.custom_id, result: r.result.type });
		continue;
	}
	const m = r.result.message;
	usage.input_tokens += m.usage.input_tokens;
	usage.output_tokens += m.usage.output_tokens;
	const text = m.content.filter((b) => b.type === 'text').map((b) => b.text).join('');
	raw.push({ id: r.custom_id, stop_reason: m.stop_reason, text, usage: m.usage });
	if (m.stop_reason === 'refusal' || m.stop_reason === 'max_tokens') {
		problems[m.stop_reason]++;
		continue;
	}
	try {
		const parsed = JSON.parse(text);
		preds[set].push(taskOf(set) === 'cloze' ? { id: r.custom_id, answer: parsed.answer } : { id: r.custom_id, output: parsed.output });
	} catch {
		problems.unparsed++;
	}
}

const write = (name, rows) => writeFileSync(join(outDir, name), rows.map((r) => JSON.stringify(r)).join('\n') + '\n');
write('raw.jsonl', raw);

const scores = { batch: batchId, usage, problems };
for (const set of sets) {
	write(`${set}.predictions.jsonl`, preds[set]);
	scores[set] = JSON.parse(execFileSync('python3', [join(dir, 'score.py'), taskOf(set), join(dir, `${set}.jsonl`), join(outDir, `${set}.predictions.jsonl`)], { encoding: 'utf8' }));
	writeFileSync(join(outDir, `${set}.scores.json`), JSON.stringify(scores[set], null, '\t'));
}
writeFileSync(join(outDir, 'scores.json'), JSON.stringify(scores, null, '\t'));
console.log(JSON.stringify(scores, null, 2));
