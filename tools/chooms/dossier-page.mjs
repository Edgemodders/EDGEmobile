// Brings the owner's "Chooms! Dossiers" page (a private claude.ai artifact) up to date with chooms/dossiers/:
// each person's list of pictures (portrait, body, places with their lines), what is already in its folder,
// and where to take what is not. The page itself (its look, the owner's own ticks, the counts) stays as it
// is: only each person's list, the count on each card and the date in the footer are written again.
//
//   node tools/chooms/dossier-page.mjs <page.html>      rewrites the saved page in place
//
// Get the page with the artifacts server's read_file first, and publish the file back after.
import { existsSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const DOSSIERS = join(dirname(fileURLToPath(import.meta.url)), '..', '..', 'chooms', 'dossiers');
const IMAGE = ['.webp', '.png', '.jpg', '.jpeg'];
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const imageOf = (dir, base) => IMAGE.map((x) => base + x).find((f) => existsSync(join(dir, f))) ?? null;

const page = process.argv[2];
if (!page) throw new Error('usage: node tools/chooms/dossier-page.mjs <page.html>');
let html = readFileSync(page, 'utf8');

function item(id, key, label, hint, file, have) {
  const k = `${id}--${key}`;
  const box = have
    ? `<input type="checkbox" class="box" id="t-${k}" data-key="${k}" checked disabled data-file="1" title="The file is in its folder">`
    : `<input type="checkbox" class="box" id="t-${k}" data-key="${k}">`;
  const copy = file.split('/').pop();
  return `<li class="item${have ? ' have' : ''}">
  ${box}
  <div class="what"><label class="label" for="t-${k}">${esc(label)}</label><div class="hint">${hint}</div></div>
  <button class="path" type="button" data-copy="${esc(copy)}" title="Copy the file name">${esc(file)}</button>
</li>`;
}

function place(id, dir, md) {
  const name = md.replace(/\.md$/, '');
  const text = readFileSync(join(dir, md), 'utf8');
  const title = text.match(/^#\s+(.+)$/m)?.[1].trim() ?? name;
  const doing = [...text.matchAll(/^-\s+(.+)$/gm)].map((m) => m[1].trim());
  const shot = text.match(/<!--\s*shot:\s*([\s\S]*?)-->/)?.[1].trim();
  const img = imageOf(dir, name);
  let hint = doing.length ? `Doing: ${doing.map(esc).join(' &middot; ')}` : '';
  if (!img && shot) hint += `${hint ? '<br>' : ''}Where: ${esc(shot)}`;
  return item(id, `place-${name}`, `Place: ${title}`, hint, `places/${img ?? `${name}.png`}`, !!img);
}

let people = 0;
let changed = 0;
const cards = [...html.matchAll(/<article class="card" id="([a-z0-9-]+)">[\s\S]*?<\/article>/g)];
for (const m of cards.reverse()) {
  const [card, id] = m;
  const dir = join(DOSSIERS, id);
  if (!existsSync(dir)) throw new Error(`no dossier folder for the page's card ${id}`);
  const keys = [...card.matchAll(/data-key="[a-z0-9-]+--([a-z0-9-]+)"/g)].map((k) => k[1]);
  const isPerson = keys.includes('body') || keys.some((k) => k.startsWith('place-')) || existsSync(join(dir, 'places'));
  if (!isPerson) continue; // a corporation, a gang, Delamain or Johnny: one profile picture, left as it is
  people++;
  const items = [];
  const portrait = imageOf(dir, 'portrait');
  items.push(item(id, 'portrait', 'Portrait', 'Face, shoulders up, in good light. Their picture in the app.', portrait ?? 'portrait.png', !!portrait));
  const body = imageOf(dir, 'body');
  items.push(item(id, 'body', 'Body', 'Head to toe, standing, on a plain background if you can.', body ?? 'body.png', !!body));
  const pdir = join(dir, 'places');
  if (existsSync(pdir)) for (const md of readdirSync(pdir).filter((f) => f.endsWith('.md')).sort()) items.push(place(id, pdir, md));
  const left = items.filter((i) => !i.includes('data-file="1"')).length;
  let next = card.replace(/<ul class="items">[\s\S]*?<\/ul>/, () => `<ul class="items">${items.join('\n')}</ul>`);
  next = next.replace(/<span class="count[^"]*" data-count>[^<]*<\/span>/, () => `<span class="count${left ? '' : ' none'}" data-count>${left ? `${left} to take` : 'All done'}</span>`);
  if (next !== card) changed++;
  html = html.slice(0, m.index) + next + html.slice(m.index + card.length);
}

// The starting numbers (the page counts again as it loads) and the footer's date.
const boxes = [...html.matchAll(/class="box"/g)].length;
const done = [...html.matchAll(/data-file="1"/g)].length;
html = html.replace(/<b id="done">\d+<\/b> of <b>\d+<\/b>/, `<b id="done">${done}</b> of <b>${boxes}</b>`)
  .replace(/<span id="left">\d+<\/span>/, `<span id="left">${boxes - done}</span>`)
  .replace(/\(checked \d{4}-\d{2}-\d{2}\)/, `(checked ${new Date().toISOString().slice(0, 10)})`);
writeFileSync(page, html);
console.log(`${people} people, ${changed} cards changed; ${done} of ${boxes} pictures in their folders`);
