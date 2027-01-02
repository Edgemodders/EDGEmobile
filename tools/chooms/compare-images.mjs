// C4's comparison (docs/design.md, "C4 plan"): the same six photo posts, from the bundled
// dossiers, through each image model Chooms! offers, written to one page side by side with each
// picture's cost, for the owner's look: which keeps each person looking like themselves.
//
//   node tools/chooms/compare-images.mjs            what it would do and about what it costs; sends nothing
//   node tools/chooms/compare-images.mjs --yes      sends them, with your keys (REDnode's shared keys)
//   --models nb3,gpt    only these (nb3, nbpro, gpt); --out <folder> instead of tests/.out/compare
//
// It spends real money with the owner's keys (about $1 to $2 for all three), so it runs only on the
// owner's word. A model whose key is not set is left out, and the page says so. The pictures and
// the page stay on this PC, in a folder git ignores; nothing here is committed.

import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { MODELS, makePicture } from '../../chooms/rednode/images.mjs';
import { getKey, hasKey } from './keys.mjs';

const repo = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const args = process.argv.slice(2);
const opt = (name) => (args.includes(name) ? args[args.indexOf(name) + 1] : null);
const yes = args.includes('--yes');
const out = opt('--out') ?? join(repo, 'tests', '.out', 'compare');
const wanted = (opt('--models') ?? Object.keys(MODELS).join(',')).split(',').filter((m) => MODELS[m]);

// The six posts: a selfie and an activity for three people of different looks, and Delamain's face.
const POSTS = [
  { who: 'judy', name: 'Judy Alvarez', kind: 'selfie', place: 'lizzies-bar', scene: 'Judy grinning at the camera in the back room, pink neon on her face, a BD headset around her neck.' },
  { who: 'judy', name: 'Judy Alvarez', kind: 'activity', place: 'her-apartment', activity: 'tinkering with her gear on the couch', scene: 'Judy cross-legged on her couch, soldering a BD rig, lamp light, focused.' },
  { who: 'panam', name: 'Panam Palmer', kind: 'selfie', place: 'badlands-road', scene: 'Panam squinting into the sun on an empty Badlands road, dust in the air, half a smile.' },
  { who: 'panam', name: 'Panam Palmer', kind: 'activity', place: 'aldecaldos-camp', activity: 'working on her car', scene: 'Panam under the hood of her car at the camp, grease on her hands, evening light.' },
  { who: 'viktor', name: 'Viktor Vektor', kind: 'activity', place: 'the-clinic', activity: 'installing chrome', scene: 'Vik at his clinic chair with a cyberarm in his hands, glasses down his nose, calm.' },
  { who: 'delamain', name: 'Delamain', kind: 'face', scene: 'Delamain\'s face glowing a warm, pleased gold, a small satisfied smile.' },
];

function dossier(p) {
  const dir = join(repo, 'chooms', 'dossiers', p.who);
  const file = (f) => (existsSync(join(dir, f)) ? join(dir, f) : null);
  const place = p.place ? file(join('places', `${p.place}.webp`)) : null;
  const md = p.place ? file(join('places', `${p.place}.md`)) : null;
  const description = md ? readFileSync(md, 'utf8').split(/\r?\n/)[0].replace(/^#\s*/, '') : null;
  return { files: { portrait: file('portrait.webp'), body: file('body.webp'), place }, description };
}

// Without --yes only whether each key is set; a key is read only to send.
const keys = {};
for (const m of wanted) keys[m] = yes ? getKey(MODELS[m].key, { tool: 'Chooms! compare-images' }) ?? null : hasKey(MODELS[m].key);
const ready = wanted.filter((m) => keys[m]);
const missing = wanted.filter((m) => !keys[m]);
const posts = POSTS.map((p) => ({ ...p, ...dossier(p) }));
const gaps = posts.filter((p) => !p.files.portrait || (p.kind === 'activity' && !p.files.body) || (p.kind !== 'face' && !p.files.place));
if (gaps.length) {
  console.error(`Images missing in the dossiers: ${gaps.map((p) => `${p.who} ${p.kind}`).join(', ')}`);
  process.exit(1);
}

console.log(`${posts.length} posts x ${ready.length} model(s): ${ready.map((m) => MODELS[m].name).join(', ') || 'none'}${missing.length ? `; no key for ${missing.map((m) => MODELS[m].name).join(', ')}` : ''}.`);
console.log('About $0.04 a picture with Nano Banana 3, $0.14 with Nano Banana Pro, GPT Image 2.6 by its tokens.');
if (!yes) {
  console.log('Nothing sent. Run again with --yes to make them (it spends money with your keys).');
  process.exit(0);
}

mkdirSync(out, { recursive: true });
const results = [];
let total = 0;
for (const [i, p] of posts.entries()) {
  for (const m of ready) {
    const at = Date.now();
    try {
      const pic = await makePicture({ model: m, key: keys[m], kind: p.kind, name: p.name, scene: p.scene, description: p.description, activity: p.activity, files: p.files });
      const file = `${i + 1}-${p.who}-${p.kind}-${m}.${pic.ext}`;
      writeFileSync(join(out, file), pic.data);
      total += pic.cost;
      results.push({ i, m, file, cost: pic.cost, s: (Date.now() - at) / 1000 });
      console.log(`${p.who} ${p.kind}, ${MODELS[m].name}: $${pic.cost.toFixed(4)}, ${((Date.now() - at) / 1000).toFixed(1)} s`);
    } catch (err) {
      results.push({ i, m, error: err.why ?? err.message });
      console.log(`${p.who} ${p.kind}, ${MODELS[m].name}: ${err.why ?? err.message}`);
    }
  }
}

// The page: a row per post (its inputs, then each model's picture with its cost and time).
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const src = (f) => (f ? `file:///${f.replace(/\\/g, '/')}` : '');
const rows = posts.map((p, i) => {
  const inputs = ['portrait', ...(p.kind === 'activity' ? ['body'] : []), ...(p.kind !== 'face' ? ['place'] : [])].map((k) => `<img class="in" src="${src(p.files[k])}" alt="${k}">`).join('');
  const cells = ready.map((m) => {
    const r = results.find((x) => x.i === i && x.m === m);
    return `<td>${r?.file ? `<img src="${esc(r.file)}"><br>$${r.cost.toFixed(4)}, ${r.s.toFixed(1)} s` : `<span class="err">${esc(r?.error ?? 'not made')}</span>`}</td>`;
  }).join('');
  return `<tr><td><b>${esc(p.name)}</b>, ${esc(p.kind)}${p.activity ? `: ${esc(p.activity)}` : ''}<br><i>${esc(p.scene)}</i><br>${inputs}</td>${cells}</tr>`;
}).join('\n');
writeFileSync(join(out, 'index.html'), `<!doctype html><meta charset="utf-8"><title>Chooms! image models compared</title>
<style>body{font:14px system-ui;background:#111;color:#ddd;margin:20px}table{border-collapse:collapse}td{vertical-align:top;padding:8px;border:1px solid #333;max-width:340px}td img{width:320px;display:block}img.in{width:96px;display:inline-block;margin:4px 4px 0 0}.err{color:#f66}</style>
<h1>Chooms! image models compared</h1>
<p>${new Date().toISOString().slice(0, 16).replace('T', ' ')}. ${posts.length} posts. Total $${total.toFixed(3)}.${missing.length ? ` No key for ${missing.map((m) => MODELS[m].name).join(', ')}.` : ''} Look: which keeps each person looking like themselves?</p>
<table><tr><th>Post and its inputs</th>${ready.map((m) => `<th>${esc(MODELS[m].name)}</th>`).join('')}</tr>
${rows}</table>`);
console.log(`Total $${total.toFixed(3)}. The page: ${join(out, 'index.html')}`);
