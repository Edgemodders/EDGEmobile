// Chooms!'s settings window. The mod (mod.mjs) keeps the settings and the images; this page
// draws them and sends changes back over the package channel. Images are chosen in a picker
// drawn here, from folders the mod lists, since the system's file picker opens behind the game;
// previews come back as data addresses, and the image picked goes back made smaller.

const { channel } = await import('rednode');
const $ = (id) => document.getElementById(id);
const SLIDERS = ['everyMinutes', 'peopleChance', 'corpChance', 'gangChance', 'maxPerCheck', 'maxCommentsPerCheck', 'weightText', 'weightSelfie', 'weightActivity', 'placeGapDays', 'johnnyChance'];

let people = [];
let current = null;
let msgTimer = null;

function message(text, tone = 'fine') {
  $('msg').textContent = text;
  $('msg').className = tone;
  $('msg').hidden = !text;
  clearTimeout(msgTimer);
  msgTimer = setTimeout(() => ($('msg').hidden = true), 6000);
}

channel.on((m) => {
  if (m.type === 'state') drawGeneral(m);
  else if (m.type === 'posting') drawPosting(m);
  else if (m.type === 'person' && m.id === current) drawPerson(m);
  else if (m.type === 'browse') drawBrowse(m);
  else if (m.type === 'peek') drawPeek(m);
  else if (m.type === 'error') message(m.text, 'error');
  else if (m.type === 'note') message(m.text, 'note');
  else if (m.type === 'image-key') $('imageKey').textContent = m.set ? `${m.model}: your ${m.service} key is set.` : `${m.model}: no ${m.service} key yet, or Chooms! may not read it. Photo posts are text until then.`;
});

// --- Posting ---------------------------------------------------------------------------------

let drawing = false;
function drawGeneral(s) {
  drawing = true;
  const g = s.general;
  $('on').toggleAttribute('checked', !!g.on);
  $('secondCheck').toggleAttribute('checked', !!g.secondCheck);
  for (const k of SLIDERS) $(k).setAttribute('value', String(g[k]));
  $('postModel').value = g.postModel;
  $('dmModel').value = g.dmModel;
  $('imageModel').value = g.imageModel;
  if (document.activeElement !== $('dailyCapUsd')) $('dailyCapUsd').value = g.dailyCapUsd;
  drawing = false;
  people = s.people;
  drawList();
  drawStory(s.story);
  drawLogos(s.logos);
}

// The logos read from the player's game (logos.mjs), or why not.
function drawLogos(l) {
  const view = $('logosView');
  if (!l) return;
  const none = l.none?.length ? ` The game has none for ${l.none.join(', ')}.` : '';
  if (l.reading) view.textContent = 'Reading the logos from your game…';
  else if (l.why && /not installed|not found|no redbridge/i.test(l.why)) view.textContent = `${l.n} of ${l.of} read. REDbridge is not installed: in REDnode's Mod Manager, pick Chooms! and press Get REDbridge, then Read the logos again.`;
  else if (l.why && /allow|permission|not granted/i.test(l.why)) view.textContent = `${l.n} of ${l.of} read. Chooms! may not use REDbridge yet: allow it in REDnode's Mod Manager (Chooms!, REDbridge), then Read the logos again.`;
  else if (l.why) view.textContent = `${l.n} of ${l.of} read. Could not read the rest: ${l.why}`;
  else view.textContent = `${l.n} of ${l.of} read from your game.${none}`;
  $('logosAgain').toggleAttribute('disabled', !!l.reading);
}
$('logosAgain').addEventListener('click', () => channel.post({ type: 'logos' }));

const LIFEPATHS = { corpo: 'Corpo', nomad: 'Nomad', streetkid: 'Street Kid' };
function drawStory(st) {
  const view = $('storyView');
  view.replaceChildren();
  const line = (label, text) => {
    const p = document.createElement('p');
    const b = document.createElement('strong');
    b.textContent = `${label}: `;
    p.append(b, text);
    view.append(p);
  };
  if (!st) {
    const p = document.createElement('p');
    p.className = 'fine';
    p.textContent = 'Load a save.';
    view.append(p);
    return;
  }
  line('V', [LIFEPATHS[st.lifepath] ?? 'lifepath not found', st.body ?? 'body not found'].join(', '));
  line('Story points passed', `${st.points} of ${st.of}`);
  line('Met', st.met.length ? st.met.join(', ') : 'no one yet');
  if (st.gone.length) line('Gone', st.gone.join(', '));
  if (st.cards?.length) line('Knowledge cards for this save', st.cards.map((c) => `${c.name} ${c.n}`).join(', '));
}

let pendingGeneral = {};
let generalTimer = null;
function setGeneral(key, value) {
  if (drawing) return;
  pendingGeneral[key] = value;
  clearTimeout(generalTimer);
  generalTimer = setTimeout(() => {
    channel.post({ type: 'general', values: pendingGeneral });
    pendingGeneral = {};
  }, 300);
}

$('on').addEventListener('change', (e) => setGeneral('on', !!e.detail?.checked));
$('secondCheck').addEventListener('change', (e) => setGeneral('secondCheck', !!e.detail?.checked));
$('postNow').addEventListener('click', () => {
  message('Asking REDagent…');
  channel.post({ type: 'post-now', who: $('who').value });
});

// The status line, today's spending, who may post now, and the log of what was asked.
const WHAT = { post: 'posted', comment: 'commented', reply: 'answered V', request: '', fight: '' };
const clock = (ms) => new Date(ms).toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit' });
function drawPosting(s) {
  $('status').textContent = s.status;
  $('postWhy').textContent = s.blocked ?? '';
  $('postWhy').hidden = !s.blocked;
  $('spent').textContent = `Spent today: ${s.spent.toFixed(3)} of ${Number(s.cap).toFixed(2)}.`;
  // The kit's rn-select (a page's own <select> does not open right in the game). Its options are
  // replaced only when they change, so an open list is not redrawn under the mouse.
  const sel = $('who');
  const keep = sel.value;
  const opts = [{ value: '', label: s.district ? `Anyone who may post in ${s.district}` : 'Anyone who may post here' }, ...s.who.map((a) => ({ value: a.id, label: a.name }))];
  if (JSON.stringify(opts) !== JSON.stringify(sel.options.map(({ value, label }) => ({ value, label })))) sel.options = opts;
  sel.value = s.who.some((a) => a.id === keep) ? keep : '';
  const rows = s.log.map((e) => {
    const p = document.createElement('p');
    const meta = Object.assign(document.createElement('span'), { className: 'meta', textContent: `${clock(e.at)} ${e.cost ? `${e.cost.toFixed(4)} ` : ''}` });
    const b = Object.assign(document.createElement('strong'), { textContent: e.name });
    p.append(meta, b, ` ${[WHAT[e.what], e.note].filter(Boolean).join(', ')}${e.text ? `: ${e.text}` : ''}`);
    return p;
  });
  $('log').replaceChildren(...(rows.length ? rows : [Object.assign(document.createElement('p'), { className: 'fine', textContent: 'Nothing asked yet.' })]));
}
for (const k of SLIDERS) {
  for (const ev of ['input', 'change']) $(k).addEventListener(ev, (e) => e.detail?.value !== undefined && setGeneral(k, Number(e.detail.value)));
}
for (const k of ['postModel', 'dmModel']) $(k).addEventListener('change', (e) => setGeneral(k, e.detail?.value ?? $(k).value));
// C4: the photos' model, and whether its key is set and Chooms! may read it.
$('imageModel').addEventListener('change', (e) => setGeneral('imageModel', e.detail?.value ?? $('imageModel').value));
$('imageKeyAsk').addEventListener('click', () => channel.post({ type: 'image-key-ask' }));
$('dailyCapUsd').addEventListener('change', () => setGeneral('dailyCapUsd', Number($('dailyCapUsd').value)));

// --- People ----------------------------------------------------------------------------------

const KIND = { cast: '', delamain: '', figure: 'story', engram: "in V's head" };
function drawList() {
  const list = $('peopleList');
  list.replaceChildren(
    ...people.map((p) => {
      const item = document.createElement('rn-item');
      item.setAttribute('value', p.id);
      if (p.id === current) item.setAttribute('selected', '');
      item.textContent = p.name;
      const end = document.createElement('span');
      end.slot = 'end';
      end.textContent = [p.portrait ? 'portrait' : '', p.body ? 'body' : '', p.settings ? `${p.settings} place${p.settings === 1 ? '' : 's'}` : '', KIND[p.kind]].filter(Boolean).join(' · ') || (p.on ? '' : 'off');
      item.append(end);
      return item;
    }),
  );
}

$('peopleList').addEventListener('select', (e) => {
  current = e.detail.value;
  $('detail').replaceChildren(Object.assign(document.createElement('p'), { className: 'fine', textContent: 'Loading…' }));
  channel.post({ type: 'person', person: current });
});

function drawPerson(p) {
  const info = people.find((x) => x.id === p.id);
  const frag = $('personTpl').content.cloneNode(true);
  const q = (sel) => frag.querySelector(sel);
  q('.name').textContent = info?.name ?? p.id;
  q('.pOn').toggleAttribute('checked', p.on);
  q('.pImages').toggleAttribute('checked', p.images);
  q('.pOn').addEventListener('change', (e) => channel.post({ type: 'person-set', person: p.id, on: !!e.detail?.checked }));
  q('.pImages').addEventListener('change', (e) => channel.post({ type: 'person-set', person: p.id, images: !!e.detail?.checked }));

  // With no image, an empty picture: an img without a source shows a broken image.
  for (const [kind, cls] of [['portrait', 'Portrait'], ['body', 'Body']]) {
    q(`.${kind}`).src = p[kind] || BLANK;
    q(`.remove${cls}`).hidden = !p[kind];
    q(`.remove${cls}`).addEventListener('click', () => channel.post({ type: 'image-remove', person: p.id, kind }));
    q(`.choose${cls}`).addEventListener('click', () => openPicker(p.id, kind));
  }
  q('.choosePlace').addEventListener('click', () => openPicker(p.id, 'setting'));
  // Delamain is an AI: only his face, on his cabs' screens. His photos are that face, changed to fit the post.
  if (p.faceOnly) {
    q('.bodyPanel').style.display = 'none';
    q('.placesPanel').style.display = 'none';
    q('.portraitNote').textContent = 'His face as his cabs\' screens show it. It is his picture in the app; he has no body or places, so his photos are this face, its look changed to fit what he posts.';
  }
  // Johnny never posts and never has photos: his portrait is only his picture beside his comments.
  if (p.engram) {
    q('.pOn').setAttribute('label', 'Comments on Chooms! (only V sees them)');
    q('.pImages').style.display = 'none';
    q('.bodyPanel').style.display = 'none';
    q('.placesPanel').style.display = 'none';
    q('.portraitNote').textContent = 'His picture beside his comments, which only V sees. He never posts and has no photos.';
  }

  // Back to the pictures and places Chooms! comes with: a second press within a few seconds.
  const reset = q('.reset');
  q('.defaults').hidden = !p.defaults;
  let armed = null;
  reset.addEventListener('click', () => {
    if (armed) {
      clearTimeout(armed);
      armed = null;
      channel.post({ type: 'reset', person: p.id });
      return;
    }
    reset.textContent = 'Press again to reset';
    armed = setTimeout(() => {
      armed = null;
      reset.textContent = 'Reset to default';
    }, 4000);
  });

  const places = q('.places');
  p.settings.forEach((s, index) => {
    const row = $('placeTpl').content.cloneNode(true).firstElementChild;
    if (s.image) row.querySelector('img').src = s.image;
    row.querySelector('img').alt = s.description || 'A place';
    const desc = row.querySelector('.desc');
    const acts = row.querySelector('.acts');
    desc.value = s.description;
    acts.value = s.activities;
    const save = () => channel.post({ type: 'setting-edit', person: p.id, index, description: desc.value, activities: acts.value });
    desc.addEventListener('change', save);
    acts.addEventListener('change', save);
    row.querySelector('.remove').addEventListener('click', () => channel.post({ type: 'setting-remove', person: p.id, index }));
    row.querySelector('.try').addEventListener('click', () => {
      save();
      channel.post({ type: 'try-post', person: p.id, index });
    });
    places.append(row);
  });
  if (!p.settings.length) places.append(Object.assign(document.createElement('p'), { className: 'fine', textContent: 'No places yet.' }));
  $('detail').replaceChildren(frag);
}

// --- Choosing an image ------------------------------------------------------------------------
// The system's file picker opens on the desktop, behind the game, and holds the cursor until it
// is found and closed. This picker is drawn in the window instead: the mod lists a folder's
// subfolders and images, sends a preview of the one selected and copies the one picked.

const BLANK = 'data:image/gif;base64,R0lGODlhAQABAAAAACH5BAEKAAEALAAAAAABAAEAAAICTAEAOw==';
let picking = null; // { person, kind, path, parent, name }

const fine = (text, cls = 'fine') => Object.assign(document.createElement('p'), { className: cls, textContent: text });
const size = (n) => (n >= 1048576 ? `${(n / 1048576).toFixed(1)} MB` : `${Math.max(1, Math.round(n / 1024))} KB`);
const day = (ms) => new Date(ms).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' });

function openPicker(personId, kind) {
  const name = people.find((x) => x.id === personId)?.name ?? personId;
  picking = { person: personId, kind, path: null, parent: null, name: null };
  $('pickTitle').textContent = { portrait: `A portrait of ${name}`, body: `${name}, head to toe` }[kind] ?? `A place for ${name}`;
  $('pickList').replaceChildren(fine('Loading…'));
  select(null);
  $('tabs').hidden = true;
  $('picker').hidden = false;
  channel.post({ type: 'browse' });
}

function closePicker() {
  picking = null;
  $('picker').hidden = true;
  $('tabs').hidden = false;
}

function browse(path, into) {
  $('pickList').replaceChildren(fine('Loading…'));
  select(null);
  channel.post({ type: 'browse', path, into });
}

function select(name) {
  if (picking) {
    picking.name = name;
    picking.data = null;
  }
  $('pickPreview').src = BLANK;
  $('pickUse').hidden = !name;
  $('pickName').textContent = name ? `${name}: loading…` : 'Select an image to see it here. PNG, JPEG or WebP, up to 12 MB.';
  for (const el of $('pickList').querySelectorAll('.entry.file')) el.classList.toggle('on', el.dataset.name === name);
  if (name) channel.post({ type: 'peek', path: picking.path, name });
}

function entry(cls, name, meta, onClick) {
  const b = document.createElement('button');
  b.type = 'button';
  b.className = `entry ${cls}`;
  b.dataset.name = name;
  const n = Object.assign(document.createElement('span'), { className: 'name', textContent: name });
  const m = Object.assign(document.createElement('span'), { className: 'meta', textContent: meta });
  b.append(n, m);
  b.addEventListener('click', onClick);
  return b;
}

function drawBrowse(m) {
  if (!picking) return;
  picking.path = m.path;
  picking.parent = m.parent;
  $('pickPath').textContent = m.path;
  $('pickPath').title = m.path;
  $('pickUp').hidden = !m.parent;
  $('pickPlaces').replaceChildren(
    ...m.places.map((pl) => {
      const b = Object.assign(document.createElement('button'), { type: 'button', className: `chip${pl.path === m.path ? ' on' : ''}`, textContent: pl.name, title: pl.path });
      b.addEventListener('click', () => browse(pl.path));
      return b;
    }),
  );
  const rows = [];
  if (m.error) rows.push(fine(m.error, 'fine error'));
  for (const d of m.dirs) rows.push(entry('dir', d, '', () => browse(m.path, d)));
  for (const f of m.files) {
    const row = entry('file', f.name, `${day(f.at)} · ${size(f.size)}`, () => select(f.name));
    row.addEventListener('dblclick', use);
    rows.push(row);
  }
  if (!m.error && !m.dirs.length && !m.files.length) rows.push(fine('No folders or images here.'));
  if (m.more) rows.push(fine('Only the first 1000 are shown.'));
  $('pickList').replaceChildren(...rows);
  $('pickList').scrollTop = 0;
}

function drawPeek(m) {
  if (!picking || m.path !== picking.path || m.name !== picking.name) return;
  if (m.error) {
    $('pickName').textContent = `${m.name}: ${m.error}`;
    $('pickUse').hidden = true;
    return;
  }
  picking.data = m.data;
  $('pickPreview').src = m.data;
  $('pickName').textContent = m.name;
}

// The picked image is kept at most 1440 pixels on its longest side, as WebP: enough for the
// image model, and a 12 MB photo is not stored as it is. Chooms!'s bundled pictures are made the
// same way (tools/chooms/export-content.mjs).
const MAX_SIDE = 1440;
const CHUNK = 256 * 1024; // base64 characters per message, a multiple of 4

async function shrink(src) {
  const img = new Image();
  img.src = src;
  await img.decode();
  const k = Math.min(1, MAX_SIDE / Math.max(img.naturalWidth, img.naturalHeight));
  const c = document.createElement('canvas');
  c.width = Math.max(1, Math.round(img.naturalWidth * k));
  c.height = Math.max(1, Math.round(img.naturalHeight * k));
  c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
  return c.toDataURL('image/webp', 0.9).split(',')[1];
}

async function use() {
  if (!picking?.name || !picking.data) return;
  const { person, kind, path, name, data } = picking;
  message(`Adding ${name}…`);
  closePicker();
  let b64;
  try {
    b64 = await shrink(data);
  } catch {
    message(`${name} could not be read as an image.`, 'error');
    return;
  }
  const upload = `${Date.now().toString(36)}${Math.random().toString(36).slice(2)}`;
  const n = Math.ceil(b64.length / CHUNK);
  for (let i = 0; i < n; i++) channel.post({ type: 'upload', upload, person, kind, i, n, chunk: b64.slice(i * CHUNK, (i + 1) * CHUNK), folder: path, name });
}

$('pickCancel').addEventListener('click', closePicker);
$('pickUp').addEventListener('click', () => picking?.parent && browse(picking.parent));
$('pickUse').addEventListener('click', use);

channel.post({ type: 'hello' });
channel.post({ type: 'image-key' });
