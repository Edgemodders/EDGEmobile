// The checks outside the game: EDGEmobile's mod.mjs (and Chooms!'s package, in the apps mode) in
// plain Node with a stand-in rednode (rednode-stub.mjs), against real quick tunnels. Node's
// WebCrypto plays the loader: it signs exactly as a phone's browser does. tests/README.md says more.
//   node tests/run.mjs full     start, pair, every refusal; leaves the keeper running
//   node tests/run.mjs relink   a restarted mod: same tunnel, the paired phone is in by signature; then stop
//   node tests/run.mjs auto     setting on, phone paired: the tunnel starts with the mod
//   node tests/run.mjs boot     the game starting, V arriving and leaving; no tunnel
//   node tests/run.mjs apps     mobile apps and Chooms!; no tunnel; ends with headless Chrome screenshots
//   node tests/run.mjs browser <minutes>   a tunnel and QR links for a real browser, Allow pressed
// full, relink and auto run in that order in one command (node tests/all.mjs does). Each mode
// exits with 1 when a check fails. What a run writes goes in tests/.out/, not committed.
import { register, createRequire } from 'node:module';
import { mkdirSync, readFileSync, writeFileSync, existsSync, cpSync, lstatSync, unlinkSync, symlinkSync } from 'node:fs';
import { spawn, spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import * as fs from 'node:fs';
import { dirname, join, resolve as pathResolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import dns from 'node:dns';
import https from 'node:https';
import http from 'node:http';
import { CLOUDFLARED, fetchCloudflared } from '../edgemobile/server/tunnel.mjs';
const HERE = dirname(fileURLToPath(import.meta.url));
const REPO = join(HERE, '..');
const WebSocket = createRequire(join(REPO, 'edgemobile', 'package.json'))('ws');
const { subtle } = globalThis.crypto;

const mode = process.argv[2] ?? 'full';
const resolver = new dns.Resolver();
resolver.setServers(['1.1.1.1']);
const lookup = (host, opts, cb) => {
  if (!host.endsWith('trycloudflare.com')) return dns.lookup(host, opts, cb);
  resolver.resolve4(host, (err, a) => (err ? cb(err) : opts.all ? cb(null, a.map((address) => ({ address, family: 4 }))) : cb(null, a[0], 4)));
};
const get = (url) => new Promise((resolve, reject) => {
  (url.startsWith('https') ? https : http).get(url, url.startsWith('https') ? { lookup } : {}, (res) => {
    let body = '';
    res.on('data', (d) => (body += d));
    res.on('end', () => resolve({ status: res.statusCode, headers: res.headers, body }));
  }).on('error', reject);
});

// Everything a run writes: the packages' data folders (data/edgemobile, data/chooms), copies of
// the apps, the picker's test folder, screenshots.
const OUT = join(HERE, '.out');
// A test deletes only inside its own tests/.out (the owner's rule, 2026-12-26: a script never
// clears a folder it did not make).
function rmSync(path, opts) {
  const p = pathResolve(path);
  if (!p.startsWith(pathResolve(OUT) + (process.platform === 'win32' ? '\\' : '/'))) throw new Error(`refusing to delete ${p}: it is not inside tests/.out`);
  fs.rmSync(p, opts);
}
const PKG = join(REPO, 'edgemobile');
const dataDir = join(OUT, 'data', 'edgemobile');
mkdirSync(dataDir, { recursive: true });

// The tunnel's cloudflared. Windows Firewall allows a program by its path, so the tests use the
// game's own copy (the one EDGEmobile's Connect window fetched), through a junction, rather than a
// copy of their own that the firewall would ask about again. With no copy in the game's folder,
// they fetch one as the mod does.
if (['full', 'relink', 'auto', 'browser'].includes(mode)) {
  const own = join(dataDir, 'cloudflared');
  const game = join(process.env.APPDATA ?? '', '@rednode', 'overlay', 'packages', 'edgemobile', 'cloudflared');
  if (!existsSync(join(own, CLOUDFLARED.version, 'cloudflared.exe'))) {
    let link = null;
    try { link = lstatSync(own); } catch {}
    if (link?.isSymbolicLink()) unlinkSync(own); // a junction to an older version: only the link goes
    if (existsSync(join(game, CLOUDFLARED.version, 'cloudflared.exe')) && !existsSync(own)) {
      symlinkSync(game, own, 'junction');
      console.log(`cloudflared: the game's copy, ${game}`);
    } else {
      console.log(`cloudflared ${CLOUDFLARED.version} is not in the game's folder: fetching it into ${own} (the firewall may ask about it)`);
      await fetchCloudflared(dataDir);
    }
  }
}

// Phones, as the loader would make them: non-extractable keys, the public key as JWK.
const b64url = (buf) => Buffer.from(buf).toString('base64url');
async function makePhone() {
  const pair = await subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, false, ['sign', 'verify']);
  const { kty, crv, x, y } = await subtle.exportKey('jwk', pair.publicKey);
  return {
    pub: { kty, crv, x, y },
    sign: async (origin, challenge) => b64url(await subtle.sign({ name: 'ECDSA', hash: 'SHA-256' }, pair.privateKey, new TextEncoder().encode(`edgemobile-auth\n${origin}\n${challenge}`))),
  };
}
// The harness keeps its phone's key between runs as a JWK (a real loader keeps it non-extractable).
async function keptPhone() {
  const f = join(dataDir, 'phone-key.json');
  let jwk;
  if (existsSync(f)) jwk = JSON.parse(readFileSync(f, 'utf8'));
  else {
    const pair = await subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, true, ['sign', 'verify']);
    jwk = await subtle.exportKey('jwk', pair.privateKey);
    writeFileSync(f, JSON.stringify(jwk));
  }
  const priv = await subtle.importKey('jwk', jwk, { name: 'ECDSA', namedCurve: 'P-256' }, false, ['sign']);
  const { kty, crv, x, y } = jwk;
  return {
    pub: { kty, crv, x, y },
    sign: async (origin, challenge) => b64url(await subtle.sign({ name: 'ECDSA', hash: 'SHA-256' }, priv, new TextEncoder().encode(`edgemobile-auth\n${origin}\n${challenge}`))),
  };
}

let state = null;
const waiters = [];
const logs = [];
globalThis.__harness = {
  services: {},
  pkgDir: PKG,
  dataDir,
  world: mode !== 'boot', // boot: the game starts with no V; the others start with V in the world
  fromMod: (m) => {
    if (m.type === 'state') state = m;
    for (const w of [...waiters]) if (w.test(m)) { waiters.splice(waiters.indexOf(w), 1); w.resolve(m); }
  },
};
const until = (test, ms = 60000, what = 'a message') => new Promise((resolve, reject) => {
  if (state && test(state)) return resolve(state);
  const w = { test, resolve };
  waiters.push(w);
  setTimeout(() => reject(new Error(`timed out waiting for ${what}`)), ms);
});
const results = [];
const check = (name, ok, extra = '') => { results.push(ok); console.log(`${ok ? 'PASS' : 'FAIL'} ${name}${extra ? ` (${extra})` : ''}`); };

if (mode === 'full') {
  // A phone paired with M1 (a session hash): must be dropped.
  writeFileSync(join(dataDir, 'phones.json'), JSON.stringify([{ id: 'old', name: 'Old phone', hash: 'ab'.repeat(32), pairedAt: '2026-10-29T00:00:00Z', lastSeen: '2026-10-29T00:00:00Z' }]));
}
if (mode === 'auto') {
  const s = JSON.parse(readFileSync(join(dataDir, 'settings.json'), 'utf8'));
  writeFileSync(join(dataDir, 'settings.json'), JSON.stringify({ ...s, autoStart: true }));
}
// The modes that do not test the tunnel never start one. `auto` leaves its setting on in the
// shared data folder, with a phone paired, so the next `apps` run started a real tunnel and its
// "not served through the tunnel" check depended on how fast it came up (found 2026-11-16).
if (mode === 'boot' || mode === 'apps') {
  try {
    const s = JSON.parse(readFileSync(join(dataDir, 'settings.json'), 'utf8'));
    if (s.autoStart) writeFileSync(join(dataDir, 'settings.json'), JSON.stringify({ ...s, autoStart: false }));
  } catch {
    // no settings yet
  }
}

// Mobile apps: the apps mode gets a fresh copy of the repo's Chooms! app beside a fresh Chooms!
// package data folder; the other modes an empty apps folder, so they test what they did before.
const appsRoot = join(OUT, mode === 'apps' ? 'apps-test' : 'apps-empty');
rmSync(appsRoot, { recursive: true, force: true });
mkdirSync(join(appsRoot, 'mobile-apps'), { recursive: true });
if (mode === 'apps') {
  cpSync(join(REPO, 'chooms', 'mobile'), join(appsRoot, 'mobile-apps', 'chooms'), { recursive: true });
  rmSync(join(dataDir, '..', 'chooms'), { recursive: true, force: true });
}
process.env.EDGEMOBILE_APPS_DIR = join(appsRoot, 'mobile-apps');
// Chooms! answers V's posts and comments within a minute or two; in this run, within a second.
process.env.CHOOMS_REPLY_MS = '300,600';
// The apps mode runs a copy of Chooms!'s package with bundled test pictures and places in content/.
const CHOOMS = mode === 'apps' ? join(appsRoot, 'pkg', 'chooms', 'rednode') : join(REPO, 'chooms', 'rednode');
const TEST_PNG = Buffer.from('89504e470d0a1a0a0000000d4948445200000001000000010806000000' + '1f15c4890000000d49444154789c6360f8cfc0f01f0005000201c5e8e0d50000000049454e44ae426082', 'hex');
const variant = (n) => Buffer.concat([TEST_PNG, Buffer.from(`variant ${n}`)]);
if (mode === 'apps') {
  cpSync(join(REPO, 'chooms', 'rednode'), CHOOMS, { recursive: true, filter: (f) => !/[\\/]content([\\/]|$)/.test(f.slice(join(REPO, 'chooms', 'rednode').length)) });
  mkdirSync(join(CHOOMS, 'content', 'people', 'viktor'), { recursive: true });
  for (const n of [1, 2, 3]) writeFileSync(join(CHOOMS, 'content', 'people', 'viktor', `v${n}.png`), variant(n));
  mkdirSync(join(CHOOMS, 'content', 'people', 'tygerclaws'), { recursive: true });
  writeFileSync(join(CHOOMS, 'content', 'people', 'tygerclaws', 't1.png'), variant(4));
  writeFileSync(join(CHOOMS, 'content', 'content.json'), JSON.stringify({ people: {
    tygerclaws: { portrait: 'people/tygerclaws/t1.png' },
    viktor: { portrait: 'people/viktor/v1.png', places: [
      { file: 'people/viktor/v2.png', description: 'His clinic, under the boxing gym', activities: ['patching up a merc'] },
      { file: 'people/viktor/v3.png', description: 'The ring upstairs', activities: [] },
    ] },
    misty: { body: 'people/misty/missing.png' },
  } }));
}
// C4: one stand-in for Google's and OpenAI's image APIs, on this PC (images.mjs takes their
// addresses from these two variables, for the tests only). Each request is kept in imageReqs;
// imageSay(request) gives [status, json].
const imageReqs = [];
let imageSay = () => [500, { error: { message: 'no answer set' } }];
const TEST_B64 = TEST_PNG.toString('base64');
const geminiOk = () => [200, { candidates: [{ content: { parts: [{ text: 'Here it is.' }, { inlineData: { mimeType: 'image/png', data: TEST_B64 } }] } }], usageMetadata: { promptTokenCount: 2240, candidatesTokenCount: 1120 } }];
const openaiOk = () => [200, { data: [{ b64_json: TEST_B64 }], usage: { input_tokens: 1000, output_tokens: 1000 }, output_format: 'png' }];
if (mode === 'apps') {
  const imgSrv = http.createServer(async (req, res) => {
    const chunks = [];
    for await (const c of req) chunks.push(c);
    const r = { url: req.url, headers: req.headers, body: Buffer.concat(chunks) };
    imageReqs.push(r);
    const [status, json] = imageSay(r);
    res.writeHead(status, { 'content-type': 'application/json' });
    res.end(JSON.stringify(json));
  });
  await new Promise((ok) => imgSrv.listen(0, '127.0.0.1', ok));
  imgSrv.unref();
  process.env.CHOOMS_GEMINI_URL = process.env.CHOOMS_OPENAI_URL = `http://127.0.0.1:${imgSrv.address().port}`;
}
globalThis.__harness.pkgDirs = { chooms: CHOOMS };
if (mode === 'apps') globalThis.__harness.world = false;

const origLog = console.log;
console.log = (...a) => { logs.push(a.join(' ')); origLog('  [mod]', ...a); };
register(pathToFileURL(join(HERE, 'hooks.mjs')));
if (mode === 'apps') globalThis.__harness.services.chooms = await import(pathToFileURL(join(CHOOMS, 'service.mjs')).href);
await import(pathToFileURL(join(PKG, 'mod.mjs')).href);
console.log = origLog;
const H = globalThis.__harness;
const port = JSON.parse(readFileSync(join(dataDir, 'settings.json'), 'utf8')).port;

function socket(base, origin) {
  const ws = new WebSocket(base.replace(/^http/, 'ws') + '/ws', { headers: { Origin: origin }, lookup });
  const got = [];
  const next = (t, ms = 15000) => take(got, [t], ms).then((m) => m ?? Promise.reject(new Error(`no ${t}`)));
  ws.on('message', (d) => got.push(JSON.parse(d)));
  const opened = new Promise((resolve) => { ws.once('open', () => resolve(true)); ws.once('error', (e) => resolve(e.message)); });
  return { ws, next, opened, got, send: (m) => ws.send(JSON.stringify(m)) };
}
// Opens a connection, signs its challenge as `phone` for `signFor`, sends hello with `extra`.
async function hello(url, phone, { signFor = url, extra = {}, sig } = {}) {
  const s = socket(url, url);
  await s.opened;
  const { challenge } = await s.next('challenge');
  s.send({ t: 'hello', pub: phone.pub, sig: sig ?? (await phone.sign(signFor, challenge)), ...extra });
  return { ...s, challenge };
}
// The first message of one of `types`, taken out of `got`; null after `ms`.
function take(got, types, ms) {
  return new Promise((resolve) => {
    const look = () => {
      const i = got.findIndex((m) => types.includes(m.t));
      if (i < 0) return false;
      clearInterval(iv);
      clearTimeout(to);
      resolve(got.splice(i, 1)[0]);
      return true;
    };
    const iv = setInterval(look, 20);
    const to = setTimeout(() => { clearInterval(iv); resolve(null); }, ms);
    look();
  });
}
const answer = async (s) => (await take(s.got, ['in', 'refused', 'code'], 15000))?.t ?? 'timeout';

async function freshKey() {
  H.toMod({ type: 'new-key' });
  await until((m) => m.type === 'state' && !!m.qr, 5000, 'a QR code');
  return { link: state.qr.link, key: new URLSearchParams(new URL(state.qr.link).hash.slice(1)).get('k') };
}

if (mode === 'full') {
  H.toMod({ type: 'hello' });
  await until((s) => s.type === 'state');
  check('an M1 phone (session hash) is dropped', logs.some((l) => /must pair again/.test(l)) && state.phones.length === 0);
  const t1 = Date.now();
  H.toMod({ type: 'start' });
  await until((s) => s.type === 'state' && (s.tunnel.status === 'ready' || s.tunnel.status === 'ended'), 90000, 'the tunnel');
  check('tunnel ready', state.tunnel.status === 'ready', `${state.tunnel.url} in ${Math.round((Date.now() - t1) / 1000)} s ${state.error ?? ''}`);
  const url = state.tunnel.url;

  let r = await get(url + '/');
  const csp = r.headers['content-security-policy'] ?? '';
  check('the page through the tunnel, framed only by the loader', r.status === 200 && r.body.includes('Pairing code') && /frame-ancestors https:\/\/mobile\.edgemodders\.ai(;|$)/.test(csp), csp.split('; ').pop());
  r = await get(`http://127.0.0.1:${port}/`);
  check('the page from 127.0.0.1 may be framed by file:// pages only (the game window)', r.status === 200 && /frame-ancestors file:(;|$)/.test(r.headers['content-security-policy']));
  r = await get(url + '/phone.js');
  check('GET /phone.js', r.status === 200 && r.body.includes('edgemobile-auth'));
  for (const p of ['/phones.json', '/connect/window.js', '/../mod.mjs', '/spike/phone.html']) {
    r = await get(url + p);
    if (r.status !== 404 || r.body !== 'Not found.') check(`refused alike: ${p}`, false, String(r.status));
  }
  check('phones.json, the window and the mod are not served', true);

  let s = socket(url, 'https://evil.example');
  check('WebSocket from another origin refused', (await s.opened) !== true);

  const { link, key } = await freshKey();
  check('QR link goes to the loader at its own address', link.startsWith('https://mobile.edgemodders.ai/#h=') && link.includes(new URL(url).host), link);

  const phone = await keptPhone();
  s = socket(url, url);
  await s.opened;
  const first = await s.next('challenge');
  check('each connection gets a challenge first', /^[A-Za-z0-9_-]{43}$/.test(first.challenge));
  s.ws.close();

  // Refusals, each after the pause, none using up the key.
  let t = Date.now();
  let a = await hello(url, phone, { extra: {} });
  check('an unknown phone without a key is refused', (await answer(a)) === 'refused' && Date.now() - t >= 900, `${Date.now() - t} ms`);
  a = await hello(url, phone, { signFor: 'https://evil-site.trycloudflare.com', extra: { key } });
  check('a signature made for another site is refused, even with the key', (await answer(a)) === 'refused');
  const old = await hello(url, phone, { extra: {} });
  await answer(old);
  a = await hello(url, phone, { sig: await phone.sign(url, old.challenge), extra: { key } });
  check('a signature over another connection\'s challenge is refused', (await answer(a)) === 'refused');
  a = await hello(url, phone, { sig: 'AAAA', extra: { key } });
  check('a broken signature is refused', (await answer(a)) === 'refused');
  const s2 = socket(url, url);
  await s2.opened;
  await s2.next('challenge');
  s2.send({ t: 'hello', key });
  check('the key alone, with no public key, is refused', (await answer(s2)) === 'refused');
  const other = await makePhone();
  a = await hello(url, other, { extra: { key: 'AAAAAAAAAAAAAAAAAAAAAA' } });
  check('a wrong key is refused', (await answer(a)) === 'refused');

  // Pairing: key, signature, code, Allow.
  const p = await hello(url, phone, { extra: { key } });
  const code = await p.next('code');
  await until((m) => m.type === 'state' && !!m.pending, 5000, 'the pending phone');
  check('the game shows the same pairing code', state.pending.code === code.code, code.code);
  check('the used key is dropped from the window', state.qr === null);
  a = await hello(url, other, { extra: { key } });
  check('the same key refused a second time', (await answer(a)) === 'refused');
  H.toMod({ type: 'allow' });
  await p.next('in');
  check('allowed: in', true);
  const saved = JSON.parse(readFileSync(join(dataDir, 'phones.json'), 'utf8'));
  const keyFile = JSON.parse(readFileSync(join(dataDir, 'phone-key.json'), 'utf8'));
  check('phones.json keeps the public key only', saved.length === 1 && saved[0].jwk.x === phone.pub.x && !('d' in saved[0].jwk) && !readFileSync(join(dataDir, 'phones.json'), 'utf8').includes(keyFile.d), Object.keys(saved[0]).join(','));
  const tick = await p.next('tick');
  check('game time arrives', tick.seconds === 3 * 86400 + 14 * 3600 + 5 * 60);

  // M3: the status line, the theme, the fonts.
  check('the top district and the rain arrive with the time', tick.district === 'Watson' && tick.rain === 'light', `${tick.district} · ${tick.rain}`);
  const firstTheme = p.got.find((m) => m.t === 'theme');
  check('the theme is sent on connecting (Night City by default)', firstTheme?.theme === 'nightcity', firstTheme?.theme);
  const second = await hello(url, phone, { extra: {} });
  await answer(second);
  p.send({ t: 'theme', theme: 'edgemodders' });
  const pushed = await second.next('theme').then(() => second.next('theme'));
  const savedTheme = JSON.parse(readFileSync(join(dataDir, 'settings.json'), 'utf8')).theme;
  check('a theme chosen on one screen reaches the others and is kept on the PC', pushed.theme === 'edgemodders' && savedTheme === 'edgemodders');
  p.send({ t: 'theme', theme: 'not-a-theme' });
  await new Promise((r) => setTimeout(r, 300));
  check('an unknown theme is ignored', JSON.parse(readFileSync(join(dataDir, 'settings.json'), 'utf8')).theme === 'edgemodders');
  p.send({ t: 'theme', theme: 'nightcity' });
  second.ws.close();
  r = await get(url + '/fonts/fonts.css');
  const faces = (r.body.match(/@font-face/g) ?? []).length;
  r = await get(url + '/fonts/rajdhani-latin-500-normal.woff2');
  check('the fonts are served from the PC', faces === 16 && r.status === 200 && r.headers['content-type'] === 'font/woff2' && /max-age=86400/.test(r.headers['cache-control']), `${faces} faces`);
  r = await get(url + '/');
  check('the page allows fonts and styles from itself only', /font-src 'self'/.test(r.headers['content-security-policy']) && !/googleapis|gstatic/.test(r.headers['content-security-policy'] + r.body));
  r = await get(url + '/fonts/../mod.mjs');
  check('nothing else is served from the fonts folder', r.status === 404);

  // Back with no key and no Allow: by signature alone.
  t = Date.now();
  a = await hello(url, phone, { extra: {} });
  check('the paired phone is back by signature alone', (await answer(a)) === 'in' && !state.pending, `${Date.now() - t} ms`);
  a = await hello(url, phone, { extra: { key: 'AAAAAAAAAAAAAAAAAAAAAA' } });
  check('a paired phone with a stale key is still in', (await answer(a)) === 'in');
  a = await hello(url, phone, { signFor: 'https://evil-site.trycloudflare.com' });
  check('the paired phone\'s signature for another site is refused', (await answer(a)) === 'refused');

  // Deny.
  const k2 = (await freshKey()).key;
  const d = await hello(url, other, { extra: { key: k2 } });
  await d.next('code');
  await until((m) => m.type === 'state' && !!m.pending, 5000);
  H.toMod({ type: 'deny' });
  check('a denied phone is refused', (await answer(d)) === 'refused');

  // Disconnect, then pair a third phone to keep for the restart checks.
  const k3 = (await freshKey()).key;
  const third = await makePhone();
  const x = await hello(url, third, { extra: { key: k3 } });
  await x.next('code');
  await until((m) => m.type === 'state' && !!m.pending, 5000);
  H.toMod({ type: 'allow' });
  await x.next('in');
  const thirdId = state.phones.find((ph) => ph.x === undefined && ph.id !== saved[0].id)?.id;
  H.toMod({ type: 'disconnect', id: thirdId });
  const closed = await new Promise((resolve) => { x.ws.once('close', () => resolve(true)); setTimeout(() => resolve(false), 3000); });
  a = await hello(url, third, { extra: {} });
  check('Disconnect closes the phone and drops its key', closed && (await answer(a)) === 'refused' && state.phones.length === 1);

  // The local session still works at 127.0.0.1 only.
  const localUrl = await new Promise((resolve) => { H.fromMod = ((orig) => (m) => { orig(m); if (m.type === 'local') resolve(m.url); })(H.fromMod); H.toMod({ type: 'local' }); });
  const ls = new URLSearchParams(new URL(localUrl).hash.slice(1)).get('s');
  const l = socket(`http://127.0.0.1:${port}`, `http://127.0.0.1:${port}`);
  await l.opened;
  await l.next('challenge');
  l.send({ t: 'hello', session: ls });
  check('local session in at 127.0.0.1', (await answer(l)) === 'in');
  const lt = socket(url, url);
  await lt.opened;
  await lt.next('challenge');
  lt.send({ t: 'hello', session: ls });
  check('local session refused through the tunnel', (await answer(lt)) === 'refused');

  writeFileSync(join(dataDir, 'run.json'), JSON.stringify({ url }));
  console.log(`\n${results.filter(Boolean).length}/${results.length} passed. Exiting without stopping (like a thread ending).`);
  process.exit(results.every(Boolean) ? 0 : 1);
}

if (mode === 'relink') {
  const prev = JSON.parse(readFileSync(join(dataDir, 'run.json'), 'utf8'));
  await until((s) => s.type === 'state' && s.tunnel.status === 'ready', 10000, 'the relinked tunnel');
  check('restarted mod reuses the running tunnel', state.tunnel.url === prev.url, state.tunnel.url);
  const a = await hello(prev.url, await keptPhone(), { extra: {} });
  check('the paired phone is in by signature after the restart', (await answer(a)) === 'in');
  H.toMod({ type: 'stop' });
  await until((s) => s.type === 'state' && s.tunnel.status === 'ended', 10000, 'the stop');
  check('Stop the tunnel ends it', true);
  console.log(`\n${results.filter(Boolean).length}/${results.length} passed.`);
  process.exit(results.every(Boolean) ? 0 : 1);
}

if (mode === 'auto') {
  check('the setting is on', state?.autoStart === true || (await until((s) => s.type === 'state', 5000)).autoStart === true);
  await until((s) => s.type === 'state' && (s.tunnel.status === 'ready' || s.tunnel.status === 'ended'), 90000, 'the tunnel');
  check('with the setting on and a phone paired, the tunnel starts with the mod', state.tunnel.status === 'ready' && logs.some((l) => /starting with the game/.test(l)), state.tunnel.url);
  const a = await hello(state.tunnel.url, await keptPhone(), { extra: {} });
  check('a new address: the paired phone is in by signature, no Allow', (await answer(a)) === 'in');
  H.toMod({ type: 'stop' });
  await until((s) => s.type === 'state' && s.tunnel.status === 'ended', 10000, 'the stop');
  console.log(`\n${results.filter(Boolean).length}/${results.length} passed.`);
  process.exit(results.every(Boolean) ? 0 : 1);
}

// The game booting with the phone window open (the crash of 2026-10-29). REDnode reports the
// main menu with no world until the plugin speaks, then the plugin says mainMenu false with no V
// yet (when the old mod crashed the game). The in-game screen connects at once; no world call
// may be made until world is true. Then V arrives: the time, district and rain follow. Then a
// load from the pause menu takes V away without the main menu, and brings V back.
if (mode === 'boot') {
  const wait = (ms) => new Promise((r) => setTimeout(r, ms));
  const liveTick = async (s, test = () => true, ms = 6000) => {
    s.got.length = 0;
    const t0 = Date.now();
    while (Date.now() - t0 < ms) {
      const m = s.got.find((m) => m.t === 'tick' && m.seconds !== null && m.district && test(m));
      if (m) return { ...m, after: Date.now() - t0 };
      await wait(100);
    }
    return null;
  };
  H.toMod({ type: 'hello' });
  const localUrl = await new Promise((resolve) => { H.fromMod = ((orig) => (m) => { orig(m); if (m.type === 'local') resolve(m.url); })(H.fromMod); H.toMod({ type: 'local' }); });
  const ls = new URLSearchParams(new URL(localUrl).hash.slice(1)).get('s');
  const l = socket(`http://127.0.0.1:${port}`, `http://127.0.0.1:${port}`);
  await l.opened;
  await l.next('challenge');
  l.send({ t: 'hello', session: ls });
  check('the in-game screen connects while the game boots', (await answer(l)) === 'in');
  await wait(2500);
  H.setWorld(false, false); // the plugin's first ui-state: past the main menu's flag, no V yet
  await wait(4000);
  const bootTicks = l.got.filter((m) => m.t === 'tick');
  check('while the game boots (world false): ticks go on, with no time and no place', bootTicks.length >= 4 && bootTicks.every((m) => m.seconds === null && !m.district && !m.rain), `${bootTicks.length} ticks`);
  check("while the game boots: no call into the game's world at all", H.worldCalls === 0, `${H.worldCalls} calls`);

  H.setWorld(true);
  const live = await liveTick(l);
  check('once world is true, the time, district and rain arrive at once', !!live && live.district === 'Watson' && live.rain === 'light' && live.after < 2500, live ? `${live.after} ms` : 'none');
  check('the district is named through loc.text', H.locCalls > 0, `${H.locCalls} reads`);

  // Another save loads from the pause menu: world goes false without the main menu.
  H.setWorld(false);
  await wait(1200); // a tick already under way may finish
  const before = H.badCalls;
  const callsBefore = H.worldCalls;
  l.got.length = 0;
  await wait(4000);
  const loadTicks = l.got.filter((m) => m.t === 'tick');
  check('during a load from the pause menu: no world call, not even on held objects', H.badCalls === before && H.worldCalls === callsBefore, `${H.worldCalls - callsBefore} calls in 4 s, ${before} bad in all`);
  check('during the load: the time and place are cleared', loadTicks.length >= 2 && loadTicks.every((m) => m.seconds === null && !m.district), `${loadTicks.length} ticks`);

  // V is back, in another language: the name follows the game's text.
  H.lang = 'ru';
  H.setWorld(true);
  const ru = await liveTick(l, (m) => m.district === 'Уотсон');
  check("back in the world, the district is read again at once, in the player's language", !!ru && ru.after < 2500, ru ? `${ru.district}, ${ru.after} ms` : 'none');

  // An unknown key: the record's own name.
  H.locNull = true;
  H.setWorld(false);
  await wait(1200);
  H.setWorld(true);
  const fallback = await liveTick(l, (m) => m.district === 'Watson');
  check("a key the game has no text for: the record's name", !!fallback, fallback?.district ?? 'none');

  // To the main menu.
  H.setWorld(false, true);
  await wait(1200);
  const menuBad = H.badCalls;
  await wait(3000);
  check('at the main menu: no world call, and none made outside the world all run', H.badCalls === menuBad && menuBad === 0, `${menuBad} bad calls in all`);

  // A load starts between two calls of one round (the 0.0.7 test): REDnode refuses the next
  // call, and the mod hears of the load 3 s later. The refusal must stop the round, stop the
  // calls until V is back, and not be logged as a failure.
  for (const what of ['GetScriptableSystemsContainer', 'GetWeatherSystem']) {
    H.locNull = false;
    H.setWorld(true);
    await liveTick(l);
    const seen = [];
    const keep = console.log;
    console.log = (...a) => { seen.push(a.join(' ')); keep(...a); };
    const bad0 = H.badCalls;
    H.eventLate = 3000;
    H.loadAt = what;
    const t0 = Date.now();
    while (!H.loadStarted && Date.now() - t0 < 8000) await wait(50);
    await wait(200);
    const calls0 = H.worldCalls;
    l.got.length = 0;
    await wait(2500); // the mod has not heard of the load yet
    const ticks = l.got.filter((m) => m.t === 'tick');
    console.log = keep;
    H.loadStarted = 0;
    check(`a load between two calls (at ${what}): one refused call, then none until V is back`, H.badCalls - bad0 === 1 && H.worldCalls === calls0, `${H.badCalls - bad0} refused, ${H.worldCalls - calls0} calls after`);
    check(`  and the phone shows no time or place meanwhile`, ticks.length >= 2 && ticks.every((m) => m.seconds === null && !m.district && !m.rain), `${ticks.length} ticks`);
    check(`  and nothing is logged as a failure`, !seen.some((s) => s.includes('Status line')), seen.join(' | ') || 'no lines');
    await wait(1000); // the late event arrives
  }
  H.setWorld(true);
  const back = await liveTick(l);
  check('V back after those loads: the time and place again', !!back, back ? `${back.district}, ${back.after} ms` : 'none');

  // EDGEmobile's service, for EDGEphone only.
  const svc = await import(pathToFileURL(join(PKG, 'service.mjs')).href);
  const mod = await import(pathToFileURL(join(PKG, 'mod.mjs')).href);
  H.caller = { id: 'edgephone', name: 'EDGEphone' };
  const scr = svc.screen();
  check('EDGEphone gets its screen and the run from the service', scr.run === svc.run() && scr.run === mod.RUN && scr.url.startsWith(`http://127.0.0.1:${port}/#s=`), scr.run);
  const ps = socket(`http://127.0.0.1:${port}`, `http://127.0.0.1:${port}`);
  await ps.opened;
  await ps.next('challenge');
  ps.send({ t: 'hello', session: new URLSearchParams(new URL(scr.url).hash.slice(1)).get('s') });
  check('the screen\'s session is in at 127.0.0.1', (await answer(ps)) === 'in');
  let refusedOthers = 0;
  for (const c of [{ id: 'some-mod', name: 'Some mod' }, { assistant: 'claude-code' }, null]) {
    H.caller = c;
    try { svc.screen(); } catch { refusedOthers++; }
    try { svc.run(); } catch { refusedOthers++; }
  }
  check('any other package, an assistant, or no caller is refused', refusedOthers === 6);

  // The phone in V's hand: EDGEmobile's setting and EDGEphone's mod (the workspot on V, the page
  // drawn on the phone), with the world calls logged by the stand-in.
  H.caller = { id: 'edgephone', name: 'EDGEphone' };
  H.services.edgemobile = svc;
  H.pkgDirs.edgephone = join(REPO, 'edgephone');
  const pageGot = [];
  (H.chan.edgephone ??= {}).fromMod = (m) => pageGot.push(m);
  await import(pathToFileURL(join(REPO, 'edgephone', 'mod.mjs')).href);
  await wait(300);
  const settingsNow = () => JSON.parse(readFileSync(join(dataDir, 'settings.json'), 'utf8'));
  const log = () => H.worldLog.map((e) => e[0]);
  let hs = svc.hand();
  check("in V's hand: off at first (on screen), with the screen's measured place on the phone", hs.mode === 'screen' && hs.want === 'away' && JSON.stringify(hs.face) === JSON.stringify(mod.HAND_FACE), JSON.stringify(hs));
  H.worldLog.length = 0;
  H.toMod({ type: 'hand-take' });
  await wait(200);
  check('  Take out while the phone is on screen does nothing', H.worldLog.length === 0 && svc.hand().want === 'away');
  H.toMod({ type: 'hand-mode', mode: 'hand' });
  await wait(200);
  check("  In V's hand picked: kept in EDGEmobile's settings, and EDGEphone's page told (it draws the screen alone)", svc.hand().mode === 'hand' && settingsNow().phoneInGame === 'hand' && pageGot.some((m) => m.type === 'mode' && m.mode === 'hand'));
  H.toMod({ type: 'hand-take' });
  await wait(300);
  const use = H.worldLog.find((e) => e[0] === 'use');
  check("  Take out: V plays phone_ws_v from EDGEphone's workspot, with combat and the mouse view held", use && use[1] === 'edgephone' && use[2] === 'player' && use[3].workspot === 'edgephone\\workspots\\phone.workspot' && use[3].entry === 'phone_ws_v' && use[3].blockAim === true && use[3].restrictions.includes('GameplayRestriction.NoCombat') && use[3].restrictions.includes('GameplayRestriction.NoCameraControl'), JSON.stringify(use));
  check('  no surface before the phone is in V\'s hand', !log().includes('surface'));
  H.slotItem = '4242';
  await wait(1500);
  check("  the phone in V's hand but still coming up (the clip runs 3.53 s): not drawn yet", !log().includes('surface'), log().join(','));
  await wait(2600);
  let surf = H.worldLog.filter((e) => e[0] === 'surface').at(-1);
  check("  the phone in V's right hand, at rest in the hold: EDGEphone's page drawn on it (no window named), at the face", surf && surf[2].entity === '4242' && surf[2].window === undefined && JSON.stringify(surf[2].offset) === JSON.stringify(mod.HAND_FACE.offset) && JSON.stringify(surf[2].size) === JSON.stringify(mod.HAND_FACE.size), JSON.stringify(surf));
  check("  EDGEmobile's window shows what EDGEphone did", /takes the phone out|holds the phone/.test(svc.hand().status), svc.hand().status);
  const face2 = { offset: [-0.009, 0.003, 0.01], euler: [-90, 0, 180], size: [0.06, 0.12] };
  H.worldLog.length = 0;
  H.toMod({ type: 'hand-face', face: face2 });
  await wait(300);
  surf = H.worldLog.filter((e) => e[0] === 'surface').at(-1);
  check('  a new place for the screen: drawn there at once, and kept', surf && JSON.stringify(surf[2].euler) === '[-90,0,180]' && JSON.stringify(settingsNow().handFace) === JSON.stringify(face2));
  H.toMod({ type: 'hand-face', face: { offset: [5, 0, 0], euler: [0, 0, 0], size: [0.06, 0.12] } });
  H.toMod({ type: 'hand-face', face: { offset: [0, 0, 0], euler: [0, 0], size: [0.06, 0.12] } });
  await wait(200);
  check('  a place 5 m off, or with a turn missing, is refused', JSON.stringify(svc.hand().face) === JSON.stringify(face2));
  H.slotItem = null;
  await wait(600);
  check('  the phone gone from the hand: the surface ends', log().at(-1) === 'clear', log().join(','));
  H.slotItem = '4242';
  await wait(600);
  H.worldLog.length = 0;
  H.toMod({ type: 'hand-put' });
  await wait(4300);
  const order = log().join(',');
  check('  Put it away: the surface ends first, then phone_ws_v_out, then V let go', /^clear,(mouse,)?jump,stop/.test(order) && H.worldLog.find((e) => e[0] === 'jump')?.[3] === 'phone_ws_v_out' && H.worldLog.find((e) => e[0] === 'stop')?.[2] === 'player', order);
  check('  and the window says the phone is away', /away/.test(svc.hand().status), svc.hand().status);
  // A workspot that does not start: said, and nothing drawn.
  H.workspotStarts = false;
  H.worldLog.length = 0;
  H.toMod({ type: 'hand-take' });
  await wait(900);
  check("  a workspot that does not start: the window says why, and nothing is drawn", /did not take the phone out/.test(svc.hand().status) && !log().includes('surface'), svc.hand().status);
  H.workspotStarts = true;
  H.toMod({ type: 'hand-put' });
  await wait(300);
  // A load while V holds it: EDGEphone lets go.
  H.toMod({ type: 'hand-take' });
  await wait(900);
  H.worldLog.length = 0;
  H.setWorld(false);
  await wait(300);
  check('  a load while V holds the phone: the surface ends, the window says so', log().includes('clear') && /left the world/.test(svc.hand().status), `${log().join(',')} / ${svc.hand().status}`);
  H.setWorld(true);
  H.toMod({ type: 'hand-put' });
  await wait(300);
  // A load that refuses the calls before REDnode says V left the world (EDGEweb's run, 2026-12-29):
  // V leaving, said once, not "following the phone failed", and nothing said after it.
  H.toMod({ type: 'hand-take' });
  await wait(900);
  H.worldLog.length = 0;
  const eventLate = H.eventLate;
  H.eventLate = 800;
  H.loadAt = 'GetTransactionSystem';
  await wait(400);
  const early = svc.hand().status;
  await wait(1200);
  check('  a load that refuses the calls first: the surface ends and the window says V left the world, with no failure after it', log().includes('clear') && /left the world/.test(early) && /left the world/.test(svc.hand().status) && !/failed/.test(svc.hand().status), `${log().join(',')} / ${early} / ${svc.hand().status}`);
  H.eventLate = eventLate;
  H.setWorld(true);
  H.toMod({ type: 'hand-put' });
  await wait(300);
  // Back on screen while V holds it: put away.
  H.toMod({ type: 'hand-take' });
  await wait(900);
  H.worldLog.length = 0;
  H.toMod({ type: 'hand-mode', mode: 'screen' });
  await wait(4300);
  check('  back to the phone on screen while V holds it: V puts it away', /^clear,jump,stop/.test(log().join(',')) && svc.hand().want === 'away' && pageGot.at(-1)?.mode === 'screen', log().join(','));
  H.toMod({ type: 'hand-face-reset' });
  await wait(200);
  check('  Back to the measured place', JSON.stringify(svc.hand().face) === JSON.stringify(mod.HAND_FACE) && settingsNow().handFace === undefined);
  // The test aid "Show where taps land" (the owner's MB10 run, 2026-12-31): from EDGEmobile's window
  // to EDGEphone's page, which passes it to its screen; not kept in the settings.
  H.toMod({ type: 'hand-marks', on: true });
  await wait(300);
  check("  Show where taps land: EDGEmobile keeps it for this run only, and EDGEphone's page is told", svc.hand().marks === true && pageGot.at(-1)?.marks === true && !('handMarks' in settingsNow()), JSON.stringify(pageGot.at(-1)));
  H.toMod({ type: 'hand-marks', on: false });
  await wait(200);
  // The key and taps on the screen (REDnode #77 and #78; the user's choices of 2026-12-30): P takes
  // the phone out and puts it away, the mouse is taken once the phone is in the hand and given back
  // when it goes, Esc on the phone's home screen puts it away, and without solo it is to look at only.
  check("  EDGEphone's key for the phone is F6 (no key of the game's), and EDGEmobile's window shows it", H.hotkeys.phone?.o.default === 'F6' && svc.hand().key === 'F6', `${H.hotkeys.phone?.o.default} / ${svc.hand().key}`);
  H.worldLog.length = 0;
  H.pressKey('phone');
  await wait(300);
  check('  the key with the phone on screen (an older REDnode) does nothing', !log().includes('use') && !log().includes('view') && svc.hand().want === 'away', log().join(','));
  // With REDnode 0.107.4 the key shows and hides EDGEphone on screen (ui.toggleView; the owner's wish).
  H.noImmersive = false;
  H.worldLog.length = 0;
  H.pressKey('phone');
  await wait(200);
  H.pressKey('phone');
  await wait(200);
  check('  the key on screen with REDnode 0.107.4: shows EDGEphone, then hides it (ui.toggleView), and takes no phone out', log().join(',') === 'view,view' && H.worldLog[0][2] === true && H.worldLog[1][2] === false && svc.hand().want === 'away', JSON.stringify(H.worldLog));
  H.noImmersive = true;
  H.toMod({ type: 'hand-mode', mode: 'hand' });
  await wait(200);
  H.slotItem = '4242';
  H.worldLog.length = 0;
  H.pressKey('phone');
  await wait(4000);
  surf = H.worldLog.filter((e) => e[0] === 'surface').at(-1);
  const took = H.worldLog.find((e) => e[0] === 'mouse');
  check('  the key in V\'s hand: V takes the phone out, its page is drawn with input, and EDGEphone takes the mouse', log()[0] === 'use' && svc.hand().want === 'out' && surf?.[2].input === true && took?.[1] === 'edgephone' && took[2] === true && /tap its screen/.test(svc.hand().status), `${log().join(',')} / ${svc.hand().status}`);
  H.worldLog.length = 0;
  H.chan.edgephone.toMod({ type: 'esc-home' });
  await wait(4300);
  check('  Esc on the phone\'s home screen: the surface ends and the mouse is given back, then the clip of putting it away', svc.hand().want === 'away' && /^clear,mouse,jump,stop/.test(log().join(',')) && H.worldLog.find((e) => e[0] === 'mouse')?.[2] === false, log().join(','));
  H.pressKey('phone');
  await wait(4000);
  H.worldLog.length = 0;
  H.giveBackMouse('player');
  H.chan.edgephone.toMod({ type: 'esc-home' }); // as if from the phone's home screen with no cursor: still away
  await wait(4300);
  check('  the player takes the mouse back: the key (or Esc) still puts the phone away, and nothing is given back twice', svc.hand().want === 'away' && log().includes('clear') && !log().includes('mouse'), log().join(','));
  H.worldLog.length = 0;
  H.pressKey('phone');
  await wait(900);
  H.pressKey('phone');
  await wait(4300);
  check('  the key twice: out, then away', /^use,.*jump,stop,clear/.test(log().join(',')) && svc.hand().want === 'away', log().join(','));
  H.mouseOk = false;
  H.worldLog.length = 0;
  H.pressKey('phone');
  await wait(4000);
  check('  no solo (and an older REDnode): the phone is out to look at only, and the window says how to tap it', svc.hand().want === 'out' && log().includes('surface') && /allow EDGEphone solo mode in the Mod Manager to tap its screen \(or update REDnode to 0\.107\.4/.test(svc.hand().status), `${log().join(',')} / ${svc.hand().status}`);
  H.pressKey('phone');
  await wait(4300);
  H.mouseOk = true;
  // REDnode 0.107.4's immersive mode (the owner's ask after MB10, 2026-12-31): first where it is there.
  H.noImmersive = false;
  H.worldLog.length = 0;
  H.pressKey('phone');
  await wait(4000);
  const imm = H.worldLog.find((e) => e[0] === 'immersive');
  check('  with REDnode 0.107.4: immersive mode in place of the mouse with solo, and the window says to tap', imm?.[1] === 'edgephone' && imm[2] === true && !log().includes('mouse') && /tap its screen/.test(svc.hand().status) && !/allow/.test(svc.hand().status), `${log().join(',')} / ${svc.hand().status}`);
  H.worldLog.length = 0;
  H.pressKey('phone');
  await wait(4300);
  check('  put away: immersive mode ends first (not solo given back), then the clip', /^clear,immersive,jump,stop/.test(log().join(',')) && H.worldLog.find((e) => e[0] === 'immersive')?.[2] === false && !log().includes('mouse'), log().join(','));
  H.immersiveOk = false;
  H.worldLog.length = 0;
  H.pressKey('phone');
  await wait(4000);
  check('  immersive mode not allowed, solo is: the mouse with solo, and the window says to allow immersive mode', log().includes('mouse') && /tap its screen/.test(svc.hand().status) && /allow EDGEphone immersive mode/.test(svc.hand().status), `${log().join(',')} / ${svc.hand().status}`);
  H.pressKey('phone');
  await wait(4300);
  H.immersiveOk = true;
  H.noImmersive = true;
  H.worldLog.length = 0;
  H.pressKey('phone');
  await wait(4000);
  H.setWorld(false);
  await wait(300);
  check('  a load while V holds the phone with the mouse: the surface ends and the mouse is given back', log().includes('clear') && H.worldLog.some((e) => e[0] === 'mouse' && e[2] === false), log().join(','));
  H.setWorld(true);
  H.toMod({ type: 'hand-put' });
  await wait(300);
  let askRefused = 0;
  for (const c of [{ id: 'some-mod', name: 'Some mod' }, null]) {
    H.caller = c;
    try { svc.handAsk('out'); } catch { askRefused++; }
    try { svc.handKey({ key: 'X' }); } catch { askRefused++; }
  }
  H.caller = { id: 'edgephone', name: 'EDGEphone' };
  check('  taking out by key and telling the key answer EDGEphone only', askRefused === 4 && svc.hand().want === 'away');
  // Take out with no phone ever reaching V's hand (a game menu open; EDGEweb's run of 2026-12-31):
  // EDGEphone stops the workspot, lets go, says so, and the window's choice goes back to away.
  H.slotItem = null;
  H.worldLog.length = 0;
  H.toMod({ type: 'hand-take' });
  await wait(5200);
  check("  no phone in V's hand within 4 s of taking it out: V let go, the window says why, and it goes back to away", log().includes('stop') && log().includes('clear') && !log().includes('surface') && /did not take the phone out/.test(svc.hand().status) && svc.hand().want === 'away', `${log().join(',')} / ${svc.hand().status} / ${svc.hand().want}`);
  H.slotItem = '4242';
  // A game menu open (the pause menu, EDGEweb's run of 2026-12-31): not taken out, and said so; the
  // workspot started there waited with the paused game and played as the menu closed.
  H.menu = true;
  H.worldLog.length = 0;
  H.toMod({ type: 'hand-take' });
  await wait(600);
  check("  Take out with a game menu open: no workspot, the window says to close the menu, and it goes back to away", !log().includes('use') && /close the game's menu/.test(svc.hand().status) && svc.hand().want === 'away', `${log().join(',')} / ${svc.hand().status} / ${svc.hand().want}`);
  H.menu = false;
  // EDGEmobile restarted keeps no key report: EDGEphone tells it again within a few seconds.
  svc.handKey({ key: null, problem: null });
  const forgot = svc.hand().key;
  await wait(5800);
  check("  EDGEmobile forgot the key (restarted): EDGEphone tells it again by itself", forgot === null && svc.hand().key === 'F6', `${forgot} / ${svc.hand().key}`);
  H.toMod({ type: 'hand-mode', mode: 'screen' }); // the data folder is kept: the next run starts on screen
  await wait(200);
  let handRefused = 0;
  for (const c of [{ id: 'some-mod', name: 'Some mod' }, null]) {
    H.caller = c;
    try { svc.hand(); } catch { handRefused++; }
    try { svc.handStatus('x'); } catch { handRefused++; }
  }
  H.caller = null;
  check("  the hand's calls answer EDGEphone only", handRefused === 4);
  console.log(`\n${results.filter(Boolean).length}/${results.length} passed.`);
  process.exit(results.every(Boolean) ? 0 : 1);
}

// C1: mobile apps and Chooms!. The game starts at the main menu; the in-game screen signs in at
// 127.0.0.1 and opens Chooms! through the bridge, as the shell would.
if (mode === 'apps') {
  const wait = (ms) => new Promise((r) => setTimeout(r, ms));
  const waitMsg = async (s, pred, ms = 8000) => {
    const t0 = Date.now();
    while (Date.now() - t0 < ms) {
      const i = s.got.findIndex(pred);
      if (i >= 0) return s.got.splice(i, 1)[0];
      await wait(30);
    }
    return null;
  };
  const base = `http://127.0.0.1:${port}`;
  // Old events out of the way, so a wait for the next one gets the next one.
  const drain = () => { for (let i = l.got.length - 1; i >= 0; i--) if (l.got[i].t === 'app-event') l.got.splice(i, 1); };
  const viaTunnelGet = (path) => new Promise((resolve, reject) => {
    http.get(base + path, { headers: { 'cf-ray': 'test' } }, (res) => { res.resume(); res.on('end', () => resolve({ status: res.statusCode })); }).on('error', reject);
  });
  const getBin = (path) => new Promise((resolve, reject) => {
    http.get(base + path, (res) => { const parts = []; res.on('data', (d) => parts.push(d)); res.on('end', () => resolve({ status: res.statusCode, headers: res.headers, body: Buffer.concat(parts) })); }).on('error', reject);
  });

  // Every call Chooms! answers, to see what a page in the browser asked for.
  const answered = [];
  const svc = H.services.chooms;
  H.services.chooms = { mobile: (req) => (answered.push(req.call), svc.mobile(req)) };

  H.toMod({ type: 'hello' });
  const localUrl = await new Promise((resolve) => { H.fromMod = ((orig) => (m) => { orig(m); if (m.type === 'local') resolve(m.url); })(H.fromMod); H.toMod({ type: 'local' }); });
  const ls = new URLSearchParams(new URL(localUrl).hash.slice(1)).get('s');
  const l = socket(base, base);
  await l.opened;
  await l.next('challenge');
  l.send({ t: 'hello', session: ls });
  check('the in-game screen is in', (await answer(l)) === 'in');
  const appsMsg = await waitMsg(l, (m) => m.t === 'apps');
  const chooms = appsMsg?.apps.find((a) => a.id === 'chooms');
  check('the installed apps arrive: Chooms!, with its icon and page', !!chooms && chooms.name === 'Chooms!' && chooms.icon === '/apps/chooms/icon.svg' && chooms.entry === '/apps/chooms/index.html', JSON.stringify(chooms));

  // Its files, and the rules they come with.
  let r = await get(`${base}/apps/chooms/index.html`);
  const acsp = r.headers['content-security-policy'] ?? '';
  check("the app's page is served, sandboxed with no network of its own", r.status === 200 && r.body.includes('Chooms!') && acsp.includes('sandbox allow-scripts allow-forms') && acsp.includes("connect-src 'none'") && !acsp.includes('allow-same-origin'), acsp);
  check('  and framed only by the shell, in the game window', acsp.includes(`frame-ancestors 'self' ${base} file:`));
  r = await getBin('/apps/chooms/fonts/teko-latin-700-normal.woff2');
  check("the app's font is served for an opaque origin (CORS)", r.status === 200 && r.headers['access-control-allow-origin'] === '*' && r.headers['content-type'] === 'font/woff2');
  r = await get(`${base}/mobile.js`);
  check('the mobile library is served', r.status === 200 && r.body.includes("op: 'call'"));
  let refusedAll = true;
  for (const p of ['/apps/chooms/../../edgemobile/mod.mjs', '/apps/chooms/%2e%2e/%2e%2e/phones.json', '/apps/chooms/..%2f..%2fphones.json', '/apps/nothing/index.html', '/apps/chooms/', '/apps/chooms/app.exe', '/media/nothing']) {
    r = await get(base + p);
    if (r.status !== 404) refusedAll = false, console.log(`  not refused: ${p} ${r.status}`);
  }
  check("nothing outside an app's folder, no unknown app, no unknown media", refusedAll);
  r = await viaTunnelGet('/apps/chooms/index.html');
  check('through the tunnel with no tunnel running: not served', r.status === 404);

  // The bridge.
  let n = 0;
  const callApp = async (call, ...args) => {
    const id = ++n;
    l.send({ t: 'app-call', id, app: 'chooms', call, args });
    const m = await waitMsg(l, (x) => x.t === 'app-result' && x.id === id);
    if (!m) throw new Error('no answer');
    if (!m.ok) throw new Error(m.error);
    return m.value;
  };
  let st = await callApp('state');
  check('before a save is loaded: Chooms! says so', st.ready === false && st.reason === 'no-save', JSON.stringify(st));
  l.send({ t: 'app-call', id: 900, app: 'nothing', call: 'state', args: [] });
  let bad = await waitMsg(l, (x) => x.t === 'app-result' && x.id === 900);
  check('a call for an app that is not installed is refused', bad && !bad.ok, bad?.error);
  l.send({ t: 'app-call', id: 901, app: 'chooms', call: '../x', args: [] });
  bad = await waitMsg(l, (x) => x.t === 'app-result' && x.id === 901);
  check('a call with a bad name is refused before the package', bad && !bad.ok && bad.error === 'Not a call.', bad?.error);
  let refused = 0;
  for (const caller of [{ id: 'some-mod' }, { assistant: 'claude-code' }, null]) {
    H.callers.chooms = caller;
    try { svc.mobile({ app: 'chooms', call: 'state', args: [] }); } catch { refused++; }
  }
  H.callers.chooms = { id: 'edgemobile' };
  try { svc.mobile({ app: 'other', call: 'state', args: [] }); } catch { refused++; }
  H.callers.chooms = null;
  check('Chooms! answers EDGEmobile for its own app only', refused === 4);

  // A save loads: a playthrough, its history, the app told.
  l.send({ t: 'app-open', app: 'chooms' });
  await wait(100);
  H.setWorld(true);
  const ev = await waitMsg(l, (m) => m.t === 'app-event' && m.app === 'chooms' && m.event === 'changed', 8000);
  check('once V is in the world, the open app hears its feed is ready', !!ev);
  const pid = H.facts.chooms_playthrough;
  check('the playthrough gets an id, kept in a game fact', Number.isInteger(pid) && pid > 0, String(pid));

  // The hand-written seed follows the save's story (docs/design.md, C3 test): in the stand-in's
  // early save Judy is met but her dive at Laguna Bend (judy-dive) and Maiko's quest (her
  // requestAt, judy-maiko) are not done, so her dive post and her Choom Request wait.
  st = await callApp('state');
  let f0 = await callApp('feed');
  let pj0 = await callApp('profile', 'judy');
  let fail0 = await callApp('accept', 'judy').then(() => null, (e) => e.message);
  check("the seed in an early save: Judy's dive post and her Choom Request wait for their quests", st.badge === 1 && !f0.posts.some((x) => /Night dive/.test(x.text)) && !pj0.posts.some((x) => /Night dive/.test(x.text)) && pj0.relation.request === null && fail0 === 'There is no Choom Request from them.', JSON.stringify({ badge: st.badge, feed: f0.posts.map((x) => x.by.id), request: pj0.relation.request, fail0 }));
  const earlyJ = H.journal;
  const judyJ = { ...earlyJ, entries: { ...earlyJ.entries, 'quests/side_quest/sq026_02_maiko': { state: 'Succeeded', at: 240000 }, 'quests/side_quest/sq030_judy_romance': { state: 'Succeeded', at: 245000 } } };
  H.journal = judyJ;
  H.setWorld(false);
  drain();
  H.setWorld(true);
  await waitMsg(l, (m) => m.t === 'app-event' && m.event === 'changed', 6000);
  st = await callApp('state');
  check('  and Chooms! is ready, with its badge', st.ready === true && st.badge === 2, JSON.stringify(st));

  let f = await callApp('feed');
  const by = f.posts.map((p) => p.by.id);
  check('the feed: who V follows, and corporations', by.includes('judy') && by.includes('jackie') && by.includes('militech') && by.includes('arasaka') && !by.includes('panam') && !by.includes('kerry'), by.join(','));
  check('  newest first', f.posts[0].by.id === 'judy' && f.posts[0].ago === '12m', `${f.posts[0].by.id} ${f.posts[0].ago}`);
  check('  chooms: Jackie', f.chooms.map((a) => a.id).join() === 'jackie');
  check('  You Might Already Know: met, not followed', ['panam', 'river', 'kerry'].every((id) => f.suggestions.some((a) => a.id === id)) && !f.suggestions.some((a) => ['judy', 'jackie', 'viktor', 'hanako'].includes(a.id)), f.suggestions.map((a) => a.id).join(','));
  let s = await callApp('search', '');
  const rank = (a) => (a.kind === 'gang' ? 2 : a.kind === 'corp' ? 1 : 0);
  const ranks = s.results.map(rank);
  const people = s.results.filter((a) => !rank(a)).map((a) => a.name);
  check('search with no words: everyone V knows, people A to Z, then corporations, then gangs', s.results.some((a) => a.id === 'kerry') && s.results.some((a) => a.id === 'arasaka') && s.results.some((a) => a.id === 'maelstrom') && !s.results.some((a) => a.id === 'hanako') && ranks.join() === [...ranks].sort().join() && people.join() === [...people].sort((a, b) => a.localeCompare(b)).join(), s.results.map((a) => a.id).join(','));
  s = await callApp('search', 'han');
  check('search finds only who V knows of (not Hanako yet)', !s.results.some((a) => a.id === 'hanako'), s.results.map((a) => a.id).join(','));
  s = await callApp('search', 'arasaka');
  check('  corporations, always', s.results.some((a) => a.id === 'arasaka'));
  let fail = await callApp('profile', 'hanako').then(() => null, (e) => e.message);
  check('  and no profile of someone V has not met', fail === 'No such account.', fail);

  // Follow, the Choom Request, comments, likes, messages.
  let p = await callApp('profile', 'judy');
  check("Judy's profile: she follows V and wants to be V's choom", p.relation.followsV && p.relation.request === 'pending' && !p.relation.canMessage);
  fail = await callApp('send', 'judy', 'hey').then(() => null, (e) => e.message);
  check('  no message before V accepts', fail === 'You can only message your chooms.', fail);
  p = await callApp('accept', 'judy');
  const badge = await waitMsg(l, (m) => m.t === 'apps' && m.apps.find((a) => a.id === 'chooms')?.badge === 1, 3000);
  check('V accepts: chooms, and the badge on the home screen drops', p.relation.choom && p.relation.canMessage && !!badge);
  let t = await callApp('send', 'judy', 'Saw your dive pics. Next time I am coming.');
  check('  and V can message her', t.messages.at(-1).mine && t.messages.at(-1).text.startsWith('Saw your dive'));
  fail = await callApp('accept', 'panam').then(() => null, (e) => e.message);
  check('V cannot accept what was never asked (or send a request)', fail === 'There is no Choom Request from them.', fail);
  p = await callApp('follow', 'panam', true);
  f = await callApp('feed');
  check("V follows Panam: her posts join the feed", p.relation.follows && f.posts.some((x) => x.by.id === 'panam') && !f.suggestions.some((a) => a.id === 'panam'));
  const judyPost = f.posts.find((x) => x.by.id === 'judy');
  let post = await callApp('like', judyPost.id, true);
  check('a like counts once', post.liked && post.likes === judyPost.likes + 1);
  post = await callApp('comment', judyPost.id, 'Gorgeous, Judy.');
  check('a comment from V', post.commentList.at(-1).by.id === 'v' && post.commentList.at(-1).text === 'Gorgeous, Judy.' && post.comments === 5);
  post = await callApp('likeComment', judyPost.id, post.commentList[0].id, true);
  check('  and a liked comment', post.commentList[0].liked);
  fail = await callApp('comment', judyPost.id, '   ').then(() => null, (e) => e.message);
  check('  an empty comment is refused', fail === 'Write something first.', fail);
  t = await callApp('threads');
  check('DMs: Jackie has one unread', t.threads.find((x) => x.with.id === 'jackie')?.unread === 1);
  await callApp('thread', 'jackie');
  const b0 = await waitMsg(l, (m) => m.t === 'apps' && m.apps.find((a) => a.id === 'chooms')?.badge === 0, 3000);
  check('  reading it clears the badge', !!b0);
  const ab = await waitMsg(l, (m) => m.t === 'app-event' && m.event === 'badge' && m.data?.count === 0, 3000);
  check('  on the home screen and in the open app', !!ab);
  const mine = await callApp('newPost', 'Heading to the Afterlife.');
  f = await callApp('feed');
  check('V posts: it is first in the feed', f.posts[0].id === mine.id && f.posts[0].by.id === 'v');

  // Images: a portrait and a place, as the settings window sends them, then a test post.
  const png = Buffer.from('89504e470d0a1a0a0000000d4948445200000001000000010806000000' + '1f15c4890000000d49444154789c6360f8cfc0f01f0005000201c5e8e0d50000000049454e44ae426082', 'hex');
  const fromWin = [];
  H.chan.chooms.fromMod = (m) => fromWin.push(m);
  H.chan.chooms.toMod({ type: 'upload', upload: 'u1', person: 'judy', kind: 'portrait', i: 0, n: 1, chunk: png.toString('base64') });
  H.chan.chooms.toMod({ type: 'upload', upload: 'u2', person: 'judy', kind: 'setting', i: 0, n: 2, chunk: png.subarray(0, 30).toString('base64') });
  H.chan.chooms.toMod({ type: 'upload', upload: 'u2', person: 'judy', kind: 'setting', i: 1, n: 2, chunk: png.subarray(30).toString('base64') });
  H.chan.chooms.toMod({ type: 'upload', upload: 'u3', person: 'judy', kind: 'setting', i: 0, n: 1, chunk: Buffer.from('not an image at all').toString('base64') });
  H.chan.chooms.toMod({ type: 'upload', upload: 'u4', person: 'judy', kind: 'body', i: 0, n: 1, chunk: png.toString('base64') });
  H.chan.chooms.toMod({ type: 'upload', upload: 'u5', person: 'jackie', kind: 'body', i: 0, n: 1, chunk: png.toString('base64') });
  H.chan.chooms.toMod({ type: 'image-remove', person: 'jackie', kind: 'body' });
  H.chan.chooms.toMod({ type: 'image-remove', person: 'jackie', kind: 'settings' });
  H.chan.chooms.toMod({ type: 'setting-edit', person: 'judy', index: 0, description: 'Lizzies Bar, the back room', activities: 'editing a BD\nfixing her rig' });
  H.chan.chooms.toMod({ type: 'try-post', person: 'judy', index: 0 });
  H.chan.chooms.toMod({ type: 'person', person: 'judy' });
  await wait(200);
  const personMsg = fromWin.filter((m) => m.type === 'person').at(-1);
  check('the window: a portrait and a place, sent in pieces; not-an-image refused', personMsg?.portrait?.startsWith('data:image/png;base64,') && personMsg.settings.length === 1 && personMsg.settings[0].activities === 'editing a BD\nfixing her rig' && fromWin.some((m) => m.type === 'error' && /Only PNG/.test(m.text)));
  const listMsg = fromWin.filter((m) => m.type === 'state').at(-1);
  const lj = (id) => listMsg?.people.find((x) => x.id === id);
  check('  a body image beside the portrait; removing one removes only it', personMsg?.body?.startsWith('data:image/png;base64,') && lj('judy')?.body && lj('judy')?.portrait && lj('jackie') && !lj('jackie').body, JSON.stringify({ judy: lj('judy'), jackie: lj('jackie') }));
  f = await callApp('feed');
  const pic = f.posts.find((x) => x.image);
  check('a test post with the place: its image, and Judy\'s portrait, as media addresses', pic?.by.id === 'judy' && /^\/media\/[A-Za-z0-9_-]{24}$/.test(pic.image.url) && /^\/media\//.test(pic.by.avatar?.url ?? ''), `${pic?.image?.url} ${pic?.by.avatar?.url}`);
  r = await getBin(pic.image.url);
  check('  the media address gives the image', r.status === 200 && r.headers['content-type'] === 'image/png' && r.body.equals(png));
  check('  with CORS, so an app can draw it (the share card)', r.headers['access-control-allow-origin'] === '*', r.headers['access-control-allow-origin']);
  check('  no file path reaches the screen', !JSON.stringify(f).includes('people/judy'));

  // The window's own picker (the system's opens behind the game): browse, peek, pick.
  const pics = join(OUT, 'pick-test');
  rmSync(pics, { recursive: true, force: true });
  fs.mkdirSync(join(pics, 'Sub folder'), { recursive: true });
  fs.writeFileSync(join(pics, 'shot.png'), png);
  fs.writeFileSync(join(pics, 'Sub folder', 'inner.png'), png);
  fs.writeFileSync(join(pics, 'notes.txt'), 'not shown');
  fs.writeFileSync(join(pics, 'fake.png'), 'not an image at all');
  const winMsg = async (send, pred) => { fromWin.length = 0; H.chan.chooms.toMod(send); for (let i = 0; i < 40; i++) { const m = fromWin.find(pred); if (m) return m; await wait(25); } return null; };
  let bw = await winMsg({ type: 'browse', path: pics }, (m) => m.type === 'browse');
  check('picker: a folder lists its subfolders and images only', bw?.path === pics && bw.dirs.join() === 'Sub folder' && bw.files.map((x) => x.name).sort().join() === 'fake.png,shot.png' && bw.parent === dirname(pics) && bw.places.length > 0, JSON.stringify(bw && { dirs: bw.dirs, files: bw.files.map((x) => x.name), places: bw.places.map((x) => x.name) }));
  bw = await winMsg({ type: 'browse', path: pics, into: 'Sub folder' }, (m) => m.type === 'browse');
  check('  into a subfolder', bw?.path === join(pics, 'Sub folder') && bw.files[0]?.name === 'inner.png');
  bw = await winMsg({ type: 'browse', path: pics, into: '..\\..' }, (m) => m.type === 'browse');
  check('  a name with a path in it is not followed', bw?.path !== pathResolve(pics, '..', '..'), bw?.path);
  const peeked = await winMsg({ type: 'peek', path: pics, name: 'shot.png' }, (m) => m.type === 'peek');
  check("  a preview of the selected image", peeked?.data === `data:image/png;base64,${png.toString('base64')}`);
  const pkBad = await winMsg({ type: 'peek', path: pics, name: 'fake.png' }, (m) => m.type === 'peek');
  check('  not-an-image refused', /Only PNG/.test(pkBad?.error ?? ''));
  const picked = await winMsg({ type: 'upload', upload: 'u6', person: 'judy', kind: 'setting', i: 0, n: 1, chunk: png.toString('base64'), folder: pics, name: 'shot.png' }, (m) => m.type === 'person');
  check('  the picked image, sent by the window, becomes a place in the package\'s folder', picked?.settings.length === 2 && picked.settings[1].image === peeked.data && fromWin.some((m) => m.type === 'note' && m.text === 'shot.png added.'));
  const pickBad = await winMsg({ type: 'peek', path: pics, name: '..\\shot.png' }, (m) => m.type === 'peek');
  check('  a name with a path in it is refused', !!pickBad?.error && !pickBad.data);
  const oldPick = await winMsg({ type: 'pick', person: 'judy', kind: 'setting', path: pics, name: 'shot.png' }, (m) => m.type === 'person');
  check('  the old pick message copies nothing', !oldPick);
  bw = await winMsg({ type: 'browse' }, (m) => m.type === 'browse');
  check('  the picker opens again where the last image came from', bw?.path === pics, bw?.path);

  // Bundled pictures and places (content/): copied into the player's folder at the first start.
  let vk = await winMsg({ type: 'person', person: 'viktor' }, (m) => m.type === 'person' && m.id === 'viktor');
  const viktorDir = join(dataDir, '..', 'chooms', 'people', 'viktor');
  check('bundled pictures: Viktor starts with the portrait and two places Chooms! comes with', vk?.portrait === `data:image/png;base64,${variant(1).toString('base64')}` && vk.settings.length === 2 && vk.settings[0].description === 'His clinic, under the boxing gym' && vk.settings[0].activities === 'patching up a merc' && vk.defaults === true && fs.existsSync(join(viktorDir, 'v2.png')), JSON.stringify(vk && { n: vk.settings.length, d: vk.defaults }));
  const mistyMsg = await winMsg({ type: 'person', person: 'misty' }, (m) => m.type === 'person' && m.id === 'misty');
  check('  a bundled image that is missing is left out', mistyMsg?.body === null);
  H.chan.chooms.toMod({ type: 'setting-remove', person: 'viktor', index: 1 });
  H.chan.chooms.toMod({ type: 'upload', upload: 'u7', person: 'viktor', kind: 'portrait', i: 0, n: 1, chunk: variant(9).toString('base64') });
  await wait(200);
  vk = await winMsg({ type: 'person', person: 'viktor' }, (m) => m.type === 'person' && m.id === 'viktor');
  const ownPortrait = JSON.parse(readFileSync(join(dataDir, '..', 'chooms', 'settings.json'), 'utf8')).people.viktor.portrait;
  check('  the player changes them: a place removed, a portrait of their own', vk?.settings.length === 1 && vk.portrait === `data:image/png;base64,${variant(9).toString('base64')}` && !fs.existsSync(join(viktorDir, 'v3.png')));
  vk = await winMsg({ type: 'reset', person: 'viktor' }, (m) => m.type === 'person' && m.id === 'viktor');
  check('  Reset to default: the bundled ones again, the player\'s own removed', vk?.settings.length === 2 && vk.portrait === `data:image/png;base64,${variant(1).toString('base64')}` && !fs.existsSync(join(dataDir, '..', 'chooms', ownPortrait)));
  const noReset = await winMsg({ type: 'reset', person: 'river' }, (m) => m.type === 'person');
  check('  no reset for a person with nothing bundled', !noReset);
  // The export makes content/ from the player's own: each person's images, named by a hash.
  // The export copies the pictures set in the game into dossiers (chooms/dossiers/<id>/).
  const exportOut = join(appsRoot, 'export-test');
  rmSync(exportOut, { recursive: true, force: true });
  const ex = spawnSync(process.execPath, [join(REPO, 'tools', 'chooms', 'export-content.mjs'), '--data', join(dataDir, '..', 'chooms'), '--out', exportOut], { encoding: 'utf8' });
  const jd = join(exportOut, 'judy');
  const jplaces = fs.existsSync(join(jd, 'places')) ? fs.readdirSync(join(jd, 'places')).sort() : [];
  const jmd = jplaces.includes('lizzies-bar-the-back-room.md') ? readFileSync(join(jd, 'places', 'lizzies-bar-the-back-room.md'), 'utf8') : '';
  check("the export: each person's portrait, body image and places into their dossier, each place with its .md", ex.status === 0 && fs.existsSync(join(jd, 'portrait.png')) && fs.existsSync(join(jd, 'body.png')) && jplaces.filter((f) => f.endsWith('.md')).length === 2 && jplaces.includes('lizzies-bar-the-back-room.png') && jmd === '# Lizzies Bar, the back room\n- editing a BD\n- fixing her rig\n' && fs.readdirSync(join(exportOut, 'viktor', 'places')).length === 4 && !fs.existsSync(join(exportOut, 'river')), `${jplaces.join(',')} | ${JSON.stringify(jmd)} | ${ex.stdout.split('\n').slice(0, 3).join(' | ')}${ex.stderr}`);

  // The dossiers: big images made 1440-pixel WebP in place, places still to take, the build.
  const sharpLib = createRequire(join(REPO, 'tools', 'chooms', 'package.json'));
  if (!fs.existsSync(join(REPO, 'tools', 'chooms', 'node_modules', 'sharp'))) spawnSync('npm ci --no-audit --no-fund', { cwd: join(REPO, 'tools', 'chooms'), stdio: 'inherit', shell: true });
  const sharp = sharpLib('sharp');
  const dos = join(appsRoot, 'dossiers-test');
  const built = join(appsRoot, 'content-test');
  const originals = join(appsRoot, 'originals-test'); // never the player's Pictures\Chooms
  rmSync(dos, { recursive: true, force: true });
  rmSync(originals, { recursive: true, force: true });
  mkdirSync(join(originals, 'panam'), { recursive: true });
  writeFileSync(join(originals, 'panam', 'portrait.png'), 'an earlier backup');
  mkdirSync(join(dos, 'panam', 'places'), { recursive: true });
  const solid = (w, hgt, r) => sharp({ create: { width: w, height: hgt, channels: 3, background: { r, g: 40, b: 60 } } }).png().toBuffer();
  writeFileSync(join(dos, 'panam', 'portrait.png'), await solid(3000, 2000, 200));
  writeFileSync(join(dos, 'panam', 'places', 'camp.png'), await solid(800, 600, 100));
  writeFileSync(join(dos, 'panam', 'places', 'camp.md'), '# The Aldecaldos camp\n- working on her car\n\n* around the campfire\n');
  writeFileSync(join(dos, 'panam', 'places', 'road.md'), '# A Badlands road\n- driving\n');
  mkdirSync(join(dos, 'maelstrom'), { recursive: true });
  writeFileSync(join(dos, 'maelstrom', 'portrait.png'), await solid(600, 600, 250));
  const dossiers = (...a) => spawnSync(process.execPath, [join(REPO, 'tools', 'chooms', 'dossiers.mjs'), '--dossiers', dos, '--backup', originals, ...a], { encoding: 'utf8' });
  let dr = dossiers();
  const pm = fs.existsSync(join(dos, 'panam', 'portrait.webp')) ? await sharp(join(dos, 'panam', 'portrait.webp')).metadata() : null;
  const preadme = fs.existsSync(join(dos, 'panam', 'README.md')) ? readFileSync(join(dos, 'panam', 'README.md'), 'utf8') : '';
  check('dossiers: a big image made a 1440-pixel WebP in place, a PNG made WebP, every person given a folder', dr.status === 0 && pm?.format === 'webp' && pm.width === 1440 && pm.height === 960 && !fs.existsSync(join(dos, 'panam', 'portrait.png')) && fs.existsSync(join(dos, 'panam', 'places', 'camp.webp')) && fs.existsSync(join(dos, 'judy', 'README.md')), dr.stdout + dr.stderr);
  const om = fs.existsSync(join(originals, 'panam', 'portrait-2.png')) ? await sharp(join(originals, 'panam', 'portrait-2.png')).metadata() : null;
  check('  the originals copied first to the backup folder, same paths; an earlier backup kept, the new one numbered', om?.format === 'png' && om.width === 3000 && readFileSync(join(originals, 'panam', 'portrait.png'), 'utf8') === 'an earlier backup' && fs.existsSync(join(originals, 'panam', 'places', 'camp.png')) && /the original is in/.test(dr.stdout), dr.stdout);
  check('  the checklist: what is there, and the place still to take', /- \[x\] Portrait: `portrait\.webp`/.test(preadme) && /- \[ \] Body/.test(preadme) && /- \[x\] Place: The Aldecaldos camp/.test(preadme) && /- \[ \] Place: A Badlands road \(`places\/road\.png`\)/.test(preadme), preadme.slice(preadme.indexOf('## Checklist')));
  dr = dossiers('--build', '--out', built);
  const cj = dr.status === 0 ? JSON.parse(readFileSync(join(built, 'content.json'), 'utf8')) : null;
  const cp = cj?.people.panam;
  check('  the build: content.json and the images by their hash; a place with no image left out', /^people\/panam\/[0-9a-f]{16}\.webp$/.test(cp?.portrait ?? '') && cp.places?.length === 1 && cp.places[0].description === 'The Aldecaldos camp' && cp.places[0].activities.join('|') === 'working on her car|around the campfire' && fs.existsSync(join(built, cp.places[0].file)) && Object.keys(cj.people).sort().join() === 'maelstrom,panam' && !fs.existsSync(join(dos, 'panam', 'places', 'road.png')), dr.stdout + dr.stderr);
  const again = dossiers('--build', '--out', built);
  check('  the same image keeps the same name', again.status === 0 && JSON.parse(readFileSync(join(built, 'content.json'), 'utf8')).people.panam.portrait === cp?.portrait);
  const mreadme = fs.existsSync(join(dos, 'maelstrom', 'README.md')) ? readFileSync(join(dos, 'maelstrom', 'README.md'), 'utf8') : '';
  const orgReadme = (id) => (fs.existsSync(join(dos, id, 'README.md')) ? readFileSync(join(dos, id, 'README.md'), 'utf8') : '');
  check("  a gang: its profile picture built and checked off; a corporation with a game logo needs none; one without (Petrochem) still to provide", /^people\/maelstrom\/[0-9a-f]{16}\.webp$/.test(cj?.people.maelstrom?.portrait ?? '') && !cj.people.maelstrom.body && /- \[x\] Profile picture: `portrait\.webp`/.test(mreadme) && /- \[x\] Profile picture: the game's own logo/.test(orgReadme('arasaka')) && /- \[ \] Profile picture \(`portrait\.png`\)/.test(orgReadme('petrochem')), JSON.stringify(cj?.people.maelstrom) + mreadme.slice(mreadme.indexOf('## Checklist')));
  mkdirSync(join(dos, 'arasaka', 'places'), { recursive: true });
  writeFileSync(join(dos, 'arasaka', 'places', 'tower.md'), '# Arasaka Tower\n');
  dr = dossiers('--dry');
  check('  a corporation with a place is refused: it has only a profile picture', dr.status === 1 && /arasaka\/: a corporation has only a profile picture/.test(dr.stderr), dr.stderr);
  rmSync(join(dos, 'arasaka', 'places'), { recursive: true });
  const dreadme = fs.existsSync(join(dos, 'delamain', 'README.md')) ? readFileSync(join(dos, 'delamain', 'README.md'), 'utf8') : '';
  writeFileSync(join(dos, 'delamain', 'body.png'), await solid(10, 10, 0));
  dr = dossiers('--dry');
  check('  Delamain, an AI: a portrait only (no places folder, no body on the checklist); a body image is refused', dr.status === 1 && /delamain\/: Delamain is an AI with only his face/.test(dr.stderr) && !fs.existsSync(join(dos, 'delamain', 'places')) && /- \[ \] Portrait/.test(dreadme) && !/Body|Place/.test(dreadme.slice(dreadme.indexOf('## Checklist'))), dr.stderr + dreadme);
  rmSync(join(dos, 'delamain', 'body.png'));
  writeFileSync(join(dos, 'panam', 'places', 'stray.png'), await solid(10, 10, 0));
  mkdirSync(join(dos, 'nobody'));
  dr = dossiers('--build', '--out', built);
  check('  a place with no .md, or a folder that is no one, stops the build and leaves content/ alone', dr.status === 1 && /stray\.png: no stray\.md/.test(dr.stderr) && /nobody\/: no one in the roster/.test(dr.stderr) && fs.existsSync(join(built, cp?.portrait ?? 'x')), dr.stderr);

  // The release notes: Nexus gets the section's hand-written summary, GitHub the section without it
  // (EDGErepo's rules: New:/Changed:/Fixed:/Removed:/Other:/Needs:, 120 characters, 13 lines with the link).
  mkdirSync(join(OUT, 'notes'), { recursive: true });
  const notesLog = join(OUT, 'notes', 'changelog.md');
  const notes = (v, ...a) => spawnSync(process.execPath, [join(REPO, 'tools', 'release', 'notes.mjs'), v, '--changelog', notesLog.slice(REPO.length + 1), ...a], { encoding: 'utf8' });
  writeFileSync(notesLog, `# Changelog\n\n## Unreleased\n\n## 9.1.0 (2026-11-25)\n\n<!-- nexus\nNew: one short line\nFixed: another\n-->\n\n### New\n\n- **A long line** with \`code\` and [a link](https://example.com).\n\n## 9.0.0 (2026-11-01)\n\n### New\n\n- No summary.\n\n## 8.0.0\n\n<!-- nexus\nNew: a line with \`code\`\nAdded: a wrong start\nNew: ${'x'.repeat(120)}\n-->\n\n- A line.\n`);
  const nx = notes('9.1.0', '--nexus');
  check('release notes: Nexus gets the summary and a "Full changelog" link last', nx.status === 0 && nx.stdout.trim().split(/\r?\n/).join('|') === 'New: one short line|Fixed: another|Full changelog: https://github.com/Edgemodders/EDGEmobile/blob/main/tests/.out/notes/changelog.md', nx.stdout + nx.stderr);
  const ngh = notes('9.1.0');
  check('  GitHub gets the section without the summary', ngh.status === 0 && !ngh.stdout.includes('nexus') && !ngh.stdout.includes('one short line') && ngh.stdout.includes('**A long line**'), ngh.stdout + ngh.stderr);
  const none = notes('9.0.0', '--nexus');
  check('  a section with no summary stops the Nexus notes', none.status === 1 && /has no Nexus summary/.test(none.stderr), none.stderr);
  const nbad = notes('8.0.0', '--nexus');
  check('  markdown, a wrong start and a line over 120 characters are each named', nbad.status === 1 && /has markdown/.test(nbad.stderr) && /"Added: a wrong start" does not start with/.test(nbad.stderr) && /is 125 characters, at most 120/.test(nbad.stderr), nbad.stderr);
  const chn = spawnSync(process.execPath, [join(REPO, 'tools', 'release', 'notes.mjs'), '0.0.0', '--nexus', '--changelog', 'docs/chooms/changelog.md'], { encoding: 'utf8' });
  check('  a version with no section still stops', chn.status === 1 && /has no section for 0\.0\.0/.test(chn.stderr), chn.stderr);

  // An older save of the same playthrough: what came after it is dropped.
  const before = H.time;
  H.time = before + 3600;
  H.setWorld(false);
  drain();
  H.setWorld(true);
  await waitMsg(l, (m) => m.t === 'app-event' && m.event === 'changed', 3000);
  await callApp('follow', 'kerry', true);
  await callApp('newPost', 'An hour later.');
  H.setWorld(false);
  H.time = before + 1800;
  drain();
  H.setWorld(true);
  await waitMsg(l, (m) => m.t === 'app-event' && m.event === 'changed', 6000);
  f = await callApp('feed');
  p = await callApp('profile', 'kerry');
  const pj = await callApp('profile', 'judy');
  check('an older save: what happened after it is gone, what happened before it stays', !f.posts.some((x) => x.text === 'An hour later.') && f.posts.some((x) => x.text === 'Heading to the Afterlife.') && !p.relation.follows && pj.relation.choom, `kerry follows ${p.relation.follows}`);
  H.setWorld(false);
  H.time = before - 7200;
  drain();
  H.setWorld(true);
  await waitMsg(l, (m) => m.t === 'app-event' && m.event === 'changed', 6000);
  const pj2 = await callApp('profile', 'judy');
  f = await callApp('feed');
  check('  an even older one: the accept, the posts and the likes go too', pj2.relation.request === 'pending' && !f.posts.some((x) => x.by.id === 'v') && !f.posts.some((x) => x.by.id === 'panam'), `judy ${pj2.relation.request}`);
  const ths = await callApp('threads');
  const dive = pj2.posts.find((x) => /Night dive/.test(x.text));
  check('  the hand-written posts, comments and messages stay, though dated after that save', dive?.comments === 4 && f.posts.some((x) => x.by.id === 'jackie') && !!ths.threads.find((t) => t.with.id === 'jackie')?.last, JSON.stringify({ judy: pj2.posts.map((x) => [x.text.slice(0, 12), x.comments]), jackie: ths.threads.find((t) => t.with.id === 'jackie') }));

  // Another playthrough: a history of its own; back to the first: the first again.
  H.setWorld(false);
  H.facts.chooms_playthrough = 0;
  drain();
  H.setWorld(true);
  await waitMsg(l, (m) => m.t === 'app-event' && m.event === 'changed', 6000);
  const pid2 = H.facts.chooms_playthrough;
  f = await callApp('feed');
  check('a new playthrough: its own id and a fresh history', pid2 && pid2 !== pid && !f.posts.some((x) => x.image) && f.posts.some((x) => x.by.id === 'judy'));
  await callApp('follow', 'kerry', true);
  H.setWorld(false);
  H.facts.chooms_playthrough = pid;
  drain();
  H.setWorld(true);
  await waitMsg(l, (m) => m.t === 'app-event' && m.event === 'changed', 6000);
  const pk = await callApp('profile', 'kerry');
  check('  back to the first: its own history again', !pk.relation.follows);
  // The stand-in's early save again, without Judy's quests, for C2 below.
  H.journal = earlyJ;
  H.setWorld(false);
  H.facts.chooms_playthrough = pid2;
  drain();
  H.setWorld(true);
  await waitMsg(l, (m) => m.t === 'app-event' && m.event === 'changed', 6000);
  const pk2 = await callApp('profile', 'kerry');
  check('  and the second keeps its own', pk2.relation.follows);

  // C2: the save's story, from its journal. The stand-in's early save: Corpo, feminine, two
  // story points, C1's five test people met.
  const c2logs = [];
  const logBefore = console.log;
  console.log = (...a) => { c2logs.push(a.join(' ')); logBefore(...a); };
  let ws = await winMsg({ type: 'hello' }, (m) => m.type === 'state');
  check('C2: the journal says who V is and who V has met', ws?.story?.lifepath === 'corpo' && ws.story.body === 'feminine' && ws.story.points === 1 && ws.story.met.join() === 'Jackie Welles,Judy Alvarez,Kerry Eurodyne,Panam Palmer,River Ward' && !ws.story.gone.length, JSON.stringify(ws?.story));
  check('  the knowledge cards for this save: start for each, and Jackie\'s for the point passed', ws?.story?.cards?.map((c) => `${c.name} ${c.n}`).join() === 'Jackie Welles 2,Judy Alvarez 1,Kerry Eurodyne 1,Panam Palmer 1,River Ward 1', JSON.stringify(ws?.story?.cards));

  // The cards themselves (chooms/rednode/cards/): every file a person, every heading start or a
  // story point; a save's cards in the story's order; a typo stops the load.
  {
    const { loadCards, cardsFor, moodOf } = await import(pathToFileURL(join(REPO, 'chooms', 'rednode', 'cards.mjs')).href);
    const storyJ = JSON.parse(readFileSync(join(REPO, 'chooms', 'rednode', 'story.json'), 'utf8'));
    const rosterJ = JSON.parse(readFileSync(join(REPO, 'chooms', 'rednode', 'roster.json'), 'utf8')).accounts;
    let real = null;
    let err = '';
    try {
      real = loadCards(join(REPO, 'chooms', 'rednode', 'cards'), { story: storyJ, roster: rosterJ });
    } catch (e) {
      err = e.message;
    }
    const people = rosterJ.map((a) => a.id);
    check('the knowledge cards: every file an account, every heading start or a story point, every account (people, corporations, gangs) with a start card', !!real && people.every((id) => real.get(id)?.has('start')), err || people.filter((id) => !real?.get(id)?.has('start')).join(',') || [...(real?.keys() ?? [])].join(','));
    // C3: the gangs (each with its districts and the game's Factions records) and the cast's
    // Choom Request points, each a story point.
    const pointIds = new Set(storyJ.points.map((p) => p.id));
    const gangs = rosterJ.filter((a) => a.kind === 'gang');
    const badGang = gangs.filter((g) => !g.districts?.length || !g.affiliations?.length || !g.affiliations.every((f) => /^Factions\.\w+$/.test(f))).map((g) => g.id);
    check('  the gangs: 11, each with districts and Factions records', gangs.length === 11 && !badGang.length, `${gangs.length} ${badGang.join(',')}`);
    const asks = rosterJ.filter((a) => a.kind === 'cast' || a.kind === 'delamain');
    const badAsk = asks.filter((a) => !pointIds.has(a.requestAt)).map((a) => `${a.id}:${a.requestAt}`);
    check('  every cast member and Delamain with a Choom Request point from story.json', !badAsk.length, badAsk.join(','));
    const ac = real ? cardsFor(real, 'aldecaldos', { 'panam-met': 1, 'panam-saul': 1 }, storyJ).map((c) => c.point).join() : '';
    check("  a gang's cards: start, then the points that touch them", ac === 'start,panam-met,panam-saul', ac);
    const wc = real ? cardsFor(real, 'wakako', { heist: 1, 'wakako-first': 1, 'wakako-all': 1 }, storyJ).map((c) => c.point).join() : '';
    check("  a fixer's cards: the prologue job, the heist, every gig in the district", wc === 'start,wakako-first,heist,wakako-all', wc);
    const jc = real ? cardsFor(real, 'judy', { heist: 1, 'judy-bd': 1, 'pl-crash': 1 }, storyJ).map((c) => c.point).join() : '';
    check('  a save\'s cards: start, then the points passed, in the story\'s order', jc === 'start,judy-bd,heist', jc);
    const jt = real ? cardsFor(real, 'judy', { heist: 200000, 'judy-bd': 300000, clouds: 0 }, storyJ).map((c) => `${c.point}@${c.at}`).join() : '';
    check('  by the game time the save passed them (the last card is the newest); a point with no time counts as the earliest', jt === 'start@null,clouds@null,heist@200000,judy-bd@300000', jt);
    const bad = join(appsRoot, 'cards-test');
    rmSync(bad, { recursive: true, force: true });
    mkdirSync(bad, { recursive: true });
    writeFileSync(join(bad, 'judy.md'), '# Judy\n\n## start\nKnows: x\n\n## judy-bdd\nKnows: y\n');
    const typo = (() => { try { loadCards(bad, { story: storyJ, roster: rosterJ }); return ''; } catch (e) { return e.message; } })();
    writeFileSync(join(bad, 'judy.md'), '# Judy\n\n## start\nKnows: x\n');
    writeFileSync(join(bad, 'nobody.md'), '# Nobody\n\n## start\nKnows: x\n');
    const stranger = (() => { try { loadCards(bad, { story: storyJ, roster: rosterJ }); return ''; } catch (e) { return e.message; } })();
    check('  a heading that is no story point, or a file that is no one, stops the load', /judy-bdd/.test(typo) && /nobody/.test(stranger), `${typo} | ${stranger}`);

    // C3: posts by themselves (chooms/rednode/posts.mjs), driven directly: a fresh history, set
    // dice, and a stand-in for agent.ask whose answers each check sets.
    const P = await import(pathToFileURL(join(REPO, 'chooms', 'rednode', 'posts.mjs')).href);
    const SP = await import(pathToFileURL(join(REPO, 'chooms', 'rednode', 'spoilers.mjs')).href);
    const { Store: UStore } = await import(pathToFileURL(join(REPO, 'chooms', 'rednode', 'store.mjs')).href);
    const seeded = (n) => () => ((n = (n + 0x6d2b79f5) | 0), (((n ^ (n >>> 15)) * (1 | n)) >>> 0) / 4294967296);
    const udir = join(appsRoot, 'c3-unit');
    rmSync(udir, { recursive: true, force: true });
    mkdirSync(udir, { recursive: true });
    const ust = new UStore({ dir: udir, roster: rosterJ });
    ust.open('u1', 400000, { relations: {}, posts: [] });
    ust.setStory({ lifepath: 'corpo', body: 'feminine', points: { partners: 252000 }, met: ['judy', 'jackie', 'panam', 'kerry', 'hanako'], dead: [] });
    const G = { peopleChance: 100, corpChance: 100, gangChance: 100, maxPerCheck: 10, maxCommentsPerCheck: 2, weightText: 100, weightSelfie: 0, weightActivity: 0, postModel: 'sonnet', dailyCapUsd: 1, secondCheck: true };
    const uasks = [];
    let answers = [];
    let checkSays = () => ({ leak: false });
    const uask = async (prompt, o) => {
      uasks.push({ prompt, ...o });
      if (o.model === 'haiku') return { text: JSON.stringify(checkSays(o.context)), cost: 0.001 };
      const next = answers.length > 1 ? answers.shift() : answers[0];
      return { text: typeof next === 'function' ? next(prompt, o) : next, cost: 0.01 };
    };
    const ledgerU = new P.Ledger(join(udir, 'posting.json'));
    let media = () => null;
    const poster = new P.Poster({ store: ust, roster: rosterJ, story: storyJ, cards: real, general: () => G, ask: uask, ledger: ledgerU, media: (id) => media(id), rand: seeded(7), replyDelayMs: [0, 0] });
    const ids = (list) => list.map((a) => a.id).sort().join();
    let cand = poster.candidates('Watson');
    check('C3: who may post in Watson: the cast V met (not Hanako, a story figure V does not follow), its corporations and its gangs', ids(cand.people) === 'jackie,judy,kerry,panam' && ids(cand.corps) === 'arasaka,traumateam' && ids(cand.gangs) === 'maelstrom,mox,scavengers,tygerclaws', `${ids(cand.people)} | ${ids(cand.corps)} | ${ids(cand.gangs)}`);
    const trials = (district, n = 200) => Array.from({ length: n }, () => poster.pick(district).filter((a) => a.kind === 'gang').length);
    let g = trials('Watson');
    check('  with every chance at 100: exactly one gang each check', g.every((x) => x === 1), `${g.filter((x) => x !== 1).length} checks without one`);
    check('  never a gang off its turf: City Center has none', trials('City Center').every((x) => x === 0));
    const badl = [P.DISTRICTS.NorthBadlands, P.DISTRICTS.SouthBadlands, P.DISTRICTS.Badlands].map((d) => ids(poster.candidates(d).gangs));
    check('  the game\'s three Badlands districts are the Badlands: the Aldecaldos and the Wraiths', badl.every((x) => x === 'aldecaldos,wraiths') && P.DISTRICTS.Dogtown_Brooklyn === 'Dogtown' && P.placeName('Kabuki_LizziesBar') === 'Lizzies Bar', badl.join(' | '));
    G.gangChance = 0;
    g = trials('Watson');
    check('  gang chance 0: none', g.every((x) => x === 0));
    G.gangChance = 10;
    g = trials('Watson', 1000);
    const rate = g.filter(Boolean).length / 10;
    check('  gang chance 10%: about one check in ten', rate > 6 && rate < 14, `${rate}%`);
    G.maxPerCheck = 2;
    check('  at most maxPerCheck posts a check', Array.from({ length: 50 }, () => poster.pick('Watson').length).every((n) => n <= 2));
    G.maxPerCheck = 10;

    // A post: one question with no tools, Sonnet, the person's cards for this save only.
    answers = [JSON.stringify({ text: 'Rig is humming tonight. Bring me something broken.' })];
    poster.where = { district: 'Watson', area: 'Kabuki', time: '21:40', day: 5 };
    let p1 = await poster.post(rosterJ.find((a) => a.id === 'judy'));
    let q = uasks.find((x) => x.model === 'sonnet');
    const cardPoints = q?.context?.cards?.map((c) => c.point) ?? [];
    check('a post: one question with tools off and Sonnet, then the Haiku check', p1?.text.startsWith('Rig is humming') && p1.gen && p1.by === 'judy' && q.tools === false && uasks.some((x) => x.model === 'haiku' && x.tools === false), JSON.stringify(uasks.map((x) => x.model)));
    check('  its context: only the cards of points this save has passed, and the place and hour', cardPoints.length > 0 && cardPoints.every((pt) => pt === 'start' || pt === 'partners') && q.context.now.area === 'Kabuki' && JSON.stringify(q.context).length < 65536, `${cardPoints.join(',')} ${JSON.stringify(q?.context?.now)}`);
    check('  it says nothing past the cards has happened', /Nothing in the story has happened beyond/.test(q.prompt) && /V is the player/.test(q.prompt));
    // The word check: an answer naming a later point is thrown away and asked for once more.
    uasks.length = 0;
    answers = [JSON.stringify({ text: 'Ran into Takemura today.' }), JSON.stringify({ text: 'Quiet night at Lizzie\'s.' })];
    p1 = await poster.post(rosterJ.find((a) => a.id === 'judy'));
    check('the spoiler words: a post naming a later point (Takemura) is thrown away and asked for again', p1?.text === "Quiet night at Lizzie's." && uasks.filter((x) => x.model === 'sonnet').length === 2 && /thrown away/.test(uasks.filter((x) => x.model === 'sonnet')[1].prompt));
    answers = [JSON.stringify({ text: 'Maiko called again.' })];
    p1 = await poster.post(rosterJ.find((a) => a.id === 'judy'));
    check('  twice: no post, and the log says why', p1 === null && /not posted: .*Maiko/.test(ledgerU.log[0].note ?? ''), ledgerU.log[0].note);
    const early = SP.forbiddenFor(poster.words, { partners: 1 });
    const late = SP.forbiddenFor(poster.words, { partners: 1, heist: 1 });
    check('  an early save may not name Takemura, Maiko or the Relic; Watson, Jackie and Evelyn are known from the start; the heist makes the Relic sayable', ['Takemura', 'Maiko', 'Relic'].every((w) => early.has(w)) && !['Watson', 'Jackie', 'Evelyn'].some((w) => early.has(w)) && !late.has('Relic') && SP.leaks('THE RELIC is mine', early).includes('Relic'), [...early].sort().join(' '));
    // The second check: the cheap model's word counts as the word check's.
    uasks.length = 0;
    let n = 0;
    checkSays = () => (++n === 1 ? { leak: true, why: 'hints at the heist' } : { leak: false });
    answers = [JSON.stringify({ text: 'Big night coming for the boys.' }), JSON.stringify({ text: 'New rig parts came in.' })];
    p1 = await poster.post(rosterJ.find((a) => a.id === 'judy'));
    const hk = uasks.find((x) => x.model === 'haiku');
    check('the second check (Haiku) throws away a leak too, and knows only the points\' notes', p1?.text === 'New rig parts came in.' && hk.context.done.length === 1 && hk.context.notYet.length === storyJ.points.length - 1, JSON.stringify({ text: p1?.text, done: hk?.context?.done?.length }));
    // Their mood now: each card with how long ago it came, the rule in the question, and the
    // second check throws away a post off the newest card's Feels and Posts.
    uasks.length = 0;
    n = 0;
    checkSays = () => (++n === 1 ? { leak: false, offTone: true, why: 'a joke while she grieves' } : { leak: false, offTone: false });
    answers = [JSON.stringify({ text: 'lol what a day' }), JSON.stringify({ text: 'Another job done. Big plans, choom.' })];
    p1 = await poster.post(rosterJ.find((a) => a.id === 'jackie'));
    const mq = uasks.find((x) => x.model !== 'haiku');
    const mk = uasks.find((x) => x.model === 'haiku');
    const mcards = mq?.context?.cards ?? [];
    check('the mood: cards with "when" (partners passed yesterday), the rule asked, and a post off their mood thrown away and asked again', p1?.text === 'Another job done. Big plans, choom.' && mcards[0]?.when === 'before the story' && mcards.at(-1)?.point === 'partners' && mcards.at(-1)?.when === 'yesterday' && /Their mood now/.test(mq.prompt) && /^Feels:/.test(mk?.context?.mood?.feels ?? '') && mk.context.mood.when === 'yesterday' && /offTone/.test(mk.prompt) && /its tone did not fit/.test(uasks.filter((x) => x.model !== 'haiku')[1]?.prompt ?? ''), JSON.stringify({ text: p1?.text, cards: mcards.map((c) => [c.point, c.when]), mood: mk?.context?.mood }));
    checkSays = () => ({ leak: false });
    // A photo post: the scene line for C4 is kept with it.
    media = () => ({ images: true, portrait: true, body: false, places: [{ description: 'her apartment', activities: ['editing a BD'] }] });
    G.weightSelfie = 100;
    G.weightText = 0;
    uasks.length = 0;
    answers = [JSON.stringify({ text: 'Home.', scene: 'Judy smiling at the camera in her apartment, neon through the blinds.' })];
    p1 = await poster.post(rosterJ.find((a) => a.id === 'judy'));
    check('a photo post (a selfie at one of her places): the caption, and the scene line kept for C4', p1?.kind === 'selfie' && /neon/.test(p1.scene) && /"scene"/.test(uasks[0].prompt), JSON.stringify(p1));
    // Photos at places: placeGapDays of game time between them, and never the same place twice running.
    media = () => ({ images: true, portrait: true, body: false, places: [{ key: 'a', description: 'her apartment', activities: [] }, { key: 'b', description: "Lizzie's", activities: [] }] });
    G.placeGapDays = 1;
    const selfie = p1;
    answers = [JSON.stringify({ text: 'Still home.' })];
    p1 = await poster.post(rosterJ.find((a) => a.id === 'judy'));
    const soon = p1?.kind;
    selfie.at -= 2 * 86400;
    answers = [JSON.stringify({ text: 'Out.', scene: "Judy at Lizzie's." })];
    p1 = await poster.post(rosterJ.find((a) => a.id === 'judy'));
    check('  a day between photos at places (text until then), and the next one somewhere else', soon === 'text' && p1?.kind === 'selfie' && p1.place === 1 && p1.placeKey === 'b', JSON.stringify({ soon, p1 }));
    G.placeGapDays = 0;
    // Delamain, an AI: with only his portrait (no body, no places) his photo is his face, changed to fit the post.
    media = () => ({ images: true, portrait: true, body: false, places: [] });
    uasks.length = 0;
    answers = [JSON.stringify({ text: 'All cabs accounted for. Mostly.', scene: 'Delamain\'s face, its glow dimmed to an uneasy amber, one eye narrowed.' })];
    p1 = await poster.post(rosterJ.find((a) => a.id === 'delamain'));
    check('  Delamain\'s photo is his face from the portrait, its look changed to fit the post; no place', p1?.kind === 'face' && /amber/.test(p1.scene) && p1.place === null && /their face/.test(uasks[0].prompt) && !/selfie/.test(uasks[0].prompt), JSON.stringify(p1));

    // C4: the picture (images.mjs), from real files, against the stand-in for the providers.
    const IM = await import(pathToFileURL(join(REPO, 'chooms', 'rednode', 'images.mjs')).href);
    const imgDir = join(udir, 'img');
    mkdirSync(imgDir, { recursive: true });
    for (const f of ['face.png', 'body.webp', 'place.jpg']) writeFileSync(join(imgDir, f), TEST_PNG);
    const files = { portrait: join(imgDir, 'face.png'), body: join(imgDir, 'body.webp'), place: join(imgDir, 'place.jpg') };
    const shot = { name: 'Judy Alvarez', scene: 'Judy at her desk, the headset pushed up.', description: 'her apartment', activity: 'editing a BD' };
    imageSay = geminiOk;
    imageReqs.length = 0;
    let pic = await IM.makePicture({ model: 'nb3', key: 'gk-test', kind: 'activity', ...shot, files });
    const gr = imageReqs[0];
    const gj = JSON.parse(gr?.body?.toString() || '{}');
    const gparts = gj.contents?.[0]?.parts ?? [];
    check('C4: Nano Banana 3: generateContent on its model, the key in its header, the prompt then the face, the body and the place, a 1:1 1K picture asked, its cost from the tokens', gr?.url === '/v1beta/models/gemini-nano-banana-3:generateContent' && gr.headers['x-goog-api-key'] === 'gk-test' && gparts.length === 4 && /editing a BD/.test(gparts[0].text) && /the same person/.test(gparts[0].text) && gparts[1].inline_data.mime_type === 'image/png' && gparts[2].inline_data.mime_type === 'image/webp' && gparts[3].inline_data.mime_type === 'image/jpeg' && gj.generationConfig.imageConfig.aspectRatio === '1:1' && gj.generationConfig.imageConfig.imageSize === '1K' && pic.ext === 'png' && pic.data.equals(TEST_PNG) && Math.abs(pic.cost - 0.0374) < 0.0005, JSON.stringify({ url: gr?.url, parts: gparts.length, cost: pic.cost }));
    imageReqs.length = 0;
    pic = await IM.makePicture({ model: 'nbpro', key: 'gk-test', kind: 'selfie', ...shot, files });
    const selfieParts = JSON.parse(imageReqs[0]?.body?.toString() || '{}').contents?.[0]?.parts ?? [];
    imageReqs.length = 0;
    await IM.makePicture({ model: 'nb3', key: 'gk-test', kind: 'face', ...shot, name: 'Delamain', files: { portrait: files.portrait } });
    const faceParts = JSON.parse(imageReqs[0]?.body?.toString() || '{}').contents?.[0]?.parts ?? [];
    check('  Nano Banana Pro on its own model; a selfie sends the face and the place, Delamain\'s face the portrait alone', imageReqs.length === 1 && selfieParts.length === 3 && /A selfie/.test(selfieParts[0].text) && faceParts.length === 2 && /Delamain cab's screen/.test(faceParts[0].text) && Math.abs(pic.cost - (2240 * 2 + 1120 * 119.65) / 1e6) < 0.0005, JSON.stringify({ selfie: selfieParts.length, face: faceParts.length, cost: pic.cost }));
    imageSay = openaiOk;
    imageReqs.length = 0;
    pic = await IM.makePicture({ model: 'gpt', key: 'sk-test', kind: 'activity', ...shot, files });
    const ob = imageReqs[0]?.body?.toString('latin1') ?? '';
    check('  GPT Image 2.6: images/edits with the key as a bearer, its model, 1024x1024, the three images as image[], its cost from the tokens', imageReqs[0]?.url === '/v1/images/edits' && imageReqs[0].headers.authorization === 'Bearer sk-test' && ob.includes('gpt-image-2.6-sunburst') && ob.includes('1024x1024') && (ob.match(/name="image\[\]"/g) ?? []).length === 3 && pic.ext === 'png' && Math.abs(pic.cost - 0.038) < 0.0005, JSON.stringify({ url: imageReqs[0]?.url, images: (ob.match(/name="image\[\]"/g) ?? []).length, cost: pic.cost }));
    const why = (pr) => pr.then(() => null, (e) => e.why ?? e.message);
    imageSay = () => [401, { error: { message: 'API key not valid. Please pass a valid API key.' } }];
    const w1 = await why(IM.makePicture({ model: 'nb3', key: 'gk-secret-123', kind: 'selfie', ...shot, files }));
    imageSay = () => [200, { promptFeedback: { blockReason: 'SAFETY' } }];
    const w2 = await why(IM.makePicture({ model: 'nb3', key: 'gk-test', kind: 'selfie', ...shot, files }));
    imageSay = () => [429, { error: { message: 'Quota exceeded' } }];
    const w3 = await why(IM.makePicture({ model: 'gpt', key: 'sk-test', kind: 'selfie', ...shot, files }));
    const w4 = await why(IM.makePicture({ model: 'gpt', key: null, kind: 'selfie', ...shot, files }));
    const w5 = await why(IM.makePicture({ model: 'nb3', key: 'gk-test', kind: 'activity', ...shot, files: { ...files, body: null } }));
    check('  refusals in words a player reads, never the key: a bad key, a blocked picture, out of credit, no key, an image not set', /^Google refused the key: API key not valid/.test(w1) && !/gk-secret/.test(w1) && w2 === 'Google refused the picture: SAFETY' && /^OpenAI says too many requests, or the key's account is out of credit/.test(w3) && /^no OpenAI key for GPT Image 2.6/.test(w4) && /not set/.test(w5), JSON.stringify([w1, w2, w3, w4, w5]));

    // C4 in the cycle: the picture asked for with the scene line, its cost against the same cap;
    // a refusal, or a cap the caption reached, posts the caption as text.
    const judy = rosterJ.find((a) => a.id === 'judy');
    media = () => ({ images: true, portrait: true, body: false, places: [{ key: 'a', description: 'her apartment', activities: [] }] });
    const picAsks = [];
    poster.picture = async (req) => (picAsks.push(req), { image: { file: 'images/u1/x.png', alt: req.scene }, cost: 0.04 });
    const spent0 = ledgerU.today;
    answers = [JSON.stringify({ text: 'Home again.', scene: 'Judy on her couch, the city glowing outside.' })];
    p1 = await poster.post(judy);
    check('C4 in the cycle: a photo post asks for its picture with its scene line and shows with it; the picture\'s cost counts against the cap', p1?.image?.file === 'images/u1/x.png' && p1.image.alt === 'Judy on her couch, the city glowing outside.' && picAsks[0]?.scene === p1.scene && picAsks[0].photo.kind === 'selfie' && picAsks[0].account.id === 'judy' && Math.abs(ledgerU.today - spent0 - 0.051) < 1e-6 && ledgerU.log[0].picture === true && Math.abs(ledgerU.log[0].cost - 0.051) < 1e-6, JSON.stringify({ image: p1?.image, spent: ledgerU.today - spent0, log: ledgerU.log[0] }));
    poster.picture = async () => { throw Object.assign(new Error('refused'), { why: 'Google refused the picture: SAFETY' }); };
    answers = [JSON.stringify({ text: 'Couch again.', scene: 'Judy asleep on the couch.' })];
    p1 = await poster.post(judy);
    check('  a picture refused: the caption posts as text, and the log says why', !!p1 && !p1.image && p1.kind === 'selfie' && /^posted as text: Google refused the picture: SAFETY/.test(ledgerU.log[0].note ?? ''), JSON.stringify({ p1, log: ledgerU.log[0] }));
    picAsks.length = 0;
    poster.picture = async (req) => (picAsks.push(req), { image: { file: 'images/u1/y.png', alt: req.scene }, cost: 0.04 });
    const capWas = G.dailyCapUsd;
    G.dailyCapUsd = ledgerU.today + 0.005;
    answers = [JSON.stringify({ text: 'Last one today.', scene: 'Judy waving goodnight.' })];
    p1 = await poster.post(judy);
    check('  the cap reached by the caption: no picture asked for, the caption as text', !!p1 && !p1.image && picAsks.length === 0 && /the cap is reached/.test(ledgerU.log[0].note ?? ''), JSON.stringify({ p1, log: ledgerU.log[0] }));
    G.dailyCapUsd = capWas;
    poster.picture = null;
    G.weightSelfie = 0;
    G.weightText = 100;
    media = () => null;

    // Follows and Choom Requests, at their story points, one request at a time; an older save takes them back.
    poster.social();
    const rel = (id) => ust.relation(id);
    check('follows: each cast member V met follows V; Choom Requests only at their points (Jackie at partners)', ['judy', 'jackie', 'panam', 'kerry'].every((id) => rel(id).followsV) && rel('jackie').request === 'pending' && rel('judy').request === null && !rel('hanako').followsV, JSON.stringify(['judy', 'jackie', 'panam', 'kerry'].map((id) => [id, rel(id).followsV, rel(id).request])));
    ust.setNow(500000);
    ust.setStory({ ...ust.data.story, points: { partners: 252000, 'judy-maiko': 480000, 'panam-help': 490000 } });
    poster.social();
    const oneAtATime = [rel('judy').request, rel('panam').request].filter(Boolean).length;
    poster.social();
    check('  two points passed: one request, then the other at the next', oneAtATime === 1 && rel('judy').request === 'pending' && rel('panam').request === 'pending');
    ust.setNow(450000);
    check('  an older save: the requests sent after it are taken back', rel('judy').request === null && rel('panam').request === null && rel('jackie').request === 'pending');
    ust.setStory({ ...ust.data.story, points: { partners: 252000 } });

    // V first: V's new post is answered by those who follow V; V's comment by the post's author.
    uasks.length = 0;
    answers = [(prompt, o) => JSON.stringify({ text: `${o.context.account.name.split(' ')[0]} here, choom.` })];
    const vp = ust.newPost('Back in Watson. Who is out tonight?');
    poster.onV({ post: vp.id });
    await poster.tick();
    const toV = vp.comments.filter((c) => c.toV);
    check('V first: V\'s new post is answered by people who follow V, told to answer V', toV.length >= 1 && toV.length <= 2 && toV.every((c) => ust.relation(c.by).followsV) && uasks.some((x) => /answer V/.test(x.prompt)), JSON.stringify(vp.comments.map((c) => c.by)));
    const jp = ust.data.posts.find((x) => x.by === 'judy' && x.gen);
    ust.comment(jp.id, 'Nice one, Judy.');
    poster.onV({ post: jp.id });
    await poster.tick();
    check('  V\'s comment on Judy\'s post: Judy answers', jp.comments.at(-1)?.by === 'judy' && jp.comments.at(-1).toV);
    // NPCs on each other's posts: someone whose cards name the author.
    const before = ust.data.posts.reduce((s, x) => s + x.comments.length, 0);
    const made = await poster.comments(2);
    const after = ust.data.posts.reduce((s, x) => s + x.comments.length, 0);
    check('NPCs comment on each other\'s posts, at most maxCommentsPerCheck', made >= 1 && made <= 2 && after - before === made, `${made}`);

    // Likes: worked out from game time, fixed for each post, more for bigger accounts.
    const at = ust.data.now;
    const kp = ust.newPost('New song tonight.', 'kerry', null, 0, { gen: true });
    const ar = ust.newPost('Security for a safer tomorrow.', 'arasaka', null, 0, { gen: true });
    const likes = (x, now) => P.grownLikes(x, { now, account: rosterJ.find((a) => a.id === x.by), vFans: 0 });
    check('likes grow with game time, the same each time they are drawn, more for a corporation', likes(kp, at) === 0 && likes(kp, at + 86400) > 0 && likes(kp, at + 86400) === likes(kp, at + 86400) && likes(ar, at + 86400) > likes(kp, at + 86400) && likes({ ...kp, seed: true }, at + 86400) === 0, `${likes(kp, at + 86400)} ${likes(ar, at + 86400)}`);
    ust.setNow(at - 10);
    check('an older save drops the posts and comments Chooms! wrote after it', !ust.data.posts.includes(kp) && !ust.data.posts.some((x) => x.comments.some((c) => c.gen && c.at > at - 10)));

    // Fights with gangs (REDnode 0.73.0, #61): counted by entity; for three game days the gang
    // posts more, is the one that posts, and its question carries the fight.
    const t0 = ust.data.now;
    ust.noteDowned({ gang: 'maelstrom', entity: '11', killed: false, district: 'Watson' });
    ust.noteDowned({ gang: 'maelstrom', entity: '11', killed: true, district: 'Watson' });
    const { fight } = ust.noteDowned({ gang: 'maelstrom', entity: '12', killed: false, district: 'Watson' });
    const fs1 = UStore.fightSummary(fight);
    check('fights: a person defeated and then killed counts once, as killed', fs1.downed === 2 && fs1.killed === 1 && ust.data.fights.length === 1, JSON.stringify(fs1));
    G.gangChance = 10;
    const gangPicks = () => Array.from({ length: 1000 }, () => poster.pick('Watson').filter((a) => a.kind === 'gang').map((a) => a.id)).flat();
    let gp = gangPicks();
    check('  a gang V fought: the gang chance of 10% becomes 30%, and that gang is the one that posts', gp.length / 10 > 25 && gp.length / 10 < 35 && gp.every((id) => id === 'maelstrom'), `${gp.length / 10}% ${[...new Set(gp)]}`);
    uasks.length = 0;
    answers = [JSON.stringify({ text: 'Somebody shot up our boys in Northside. We remember faces.' })];
    await poster.post(rosterJ.find((a) => a.id === 'maelstrom'));
    const fq = uasks.find((x) => x.model === 'sonnet');
    check('  its question carries the fight: when, where, how many', /V fought them lately/.test(fq?.prompt ?? '') && JSON.stringify(fq?.context?.fightsWithV) === JSON.stringify([{ when: 'today', district: 'Watson', downed: 2, killed: 1 }]), JSON.stringify(fq?.context?.fightsWithV));
    G.gangChance = 0;
    check('  gangs switched off (chance 0): still none', gangPicks().length === 0);
    G.gangChance = 10;
    ust.setNow(t0 + 3 * 86400 + 60);
    gp = gangPicks();
    check('  three game days later the fight is forgotten: the chance is 10% again, any gang of the district', !poster.fightsWith('maelstrom').length && gp.length / 10 > 6 && gp.length / 10 < 14 && new Set(gp).size > 1, `${gp.length / 10}%`);
    ust.setNow(t0 - 1);
    check('  an older save forgets a fight that came after it', !ust.data.fights.length);

    // The cap: Chooms! stops for the day at dailyCapUsd; a refusal says what is wrong.
    G.dailyCapUsd = ledgerU.today + 0.005; // less than one post costs
    answers = [JSON.stringify({ text: 'One more.' })];
    let out = await poster.cycle({ district: 'Watson', area: null, time: '22:00', day: 5 }, { who: 'kerry' });
    const spentAfter = ledgerU.today;
    out = await poster.cycle({ district: 'Watson', area: null, time: '22:00', day: 5 }, { who: 'kerry' });
    check('the cap: once today\'s spending reaches it, the next check asks nothing', out.stopped === 'cap' && out.posts === 0 && ledgerU.today === spentAfter, JSON.stringify(out));
    G.dailyCapUsd = 1;
    const kinds = ['"chooms" must ask for the agent permission: "permissions": ["agent"] in its rednode-app.json', 'The player has not allowed this package to ask the assistant yet. They can allow it in the launcher or the Mod Manager.', 'No assistant is running. Install REDagent and switch it on.', 'This mod has reached its daily limit of $0.25 in REDagent.', 'The player has paused this mod in REDagent.', 'The assistant did not answer within 5 minutes.'].map(P.problemOf);
    check('  REDnode\'s and REDagent\'s refusals each name what is wrong', kinds.join() === 'not-allowed,not-allowed,no-agent,agent-cap,agent-paused,error', kinds.join());
    check('  an answer in a sentence or a code block is still read', P.parseAnswer('Sure!\n```json\n{"text": "hi"}\n```')?.text === 'hi' && P.parseAnswer('no json') === null);

    // Johnny Silverhand (the user's rule, 2026-11-29): in from relic; never posts; comments under
    // V's posts and others' in V's feed, which only V sees and no one else reads or answers.
    const jn = rosterJ.find((a) => a.id === 'johnny');
    G.johnnyChance = 100;
    const beforeRelic = poster.johnnyCanTalk();
    ust.setStory({ ...ust.data.story, points: { partners: 252000, heist: 300000, relic: 320000 }, met: [...ust.data.story.met, 'johnny'] });
    const jcards = real ? cardsFor(real, 'johnny', ust.data.story.points, storyJ).map((c) => c.point).join() : '';
    check('Johnny: his cards from relic, Says read as his mood; met, he still never posts', jn?.kind === 'engram' && !beforeRelic && poster.johnnyCanTalk() && jcards === 'start,relic' && /Says:/.test(moodOf(real?.get('johnny')?.get('relic') ?? '')) && !ids(poster.candidates('Watson').people).includes('johnny') && !poster.pick('Watson', { who: 'johnny' }).length, `${beforeRelic} ${jcards} ${ids(poster.candidates('Watson').people)}`);
    const jvp = ust.newPost('Long night. Heading home.');
    G.secondCheck = false;
    uasks.length = 0;
    answers = [JSON.stringify({ text: 'Home. Like you have one. Keep walking, merc.' })];
    const jmade = await poster.johnnyComments({ force: true });
    const jcm = jvp.comments.at(-1);
    const jq = uasks.find((x) => x.model !== 'haiku');
    check("  his comment: under V's own post, marked only V, asked with his rule (the future never), his own recent comments, and the second check even with it off", jmade === 1 && jcm?.by === 'johnny' && jcm.onlyV === true && /The future: never/.test(jq?.prompt ?? '') && /Only V sees it/.test(jq.prompt) && Array.isArray(jq.context.theirRecentComments) && !('theirRecentPosts' in jq.context) && uasks.some((x) => x.model === 'haiku' && /how the story ends/.test(x.prompt)), JSON.stringify({ jmade, jcm, models: uasks.map((x) => x.model) }));
    uasks.length = 0;
    answers = [JSON.stringify({ text: 'Get home safe, V.' })];
    await poster.comment(rosterJ.find((a) => a.id === 'judy'), jvp);
    const oq = uasks.find((x) => x.model !== 'haiku');
    check("  no one else reads it: Judy's question on that post leaves it out; it gathers no likes", !!oq && !oq.context.comments.some((c) => c.by === 'Johnny Silverhand') && P.grownLikes(jcm, { now: ust.data.now + 86400, account: jn, vFans: 0, comment: true }) === 0, JSON.stringify(oq?.context?.comments));
    ust.npcComment(jvp.id, 'johnny', 'Still here, by the way.', { onlyV: true });
    ust.comment(jvp.id, 'Shut up, Johnny.');
    poster.onV({ post: jvp.id });
    const queued = poster.replies.filter((r) => r.post === jvp.id).map((r) => r.by).join();
    answers = [JSON.stringify({ text: 'Make me.' })];
    await poster.tick();
    check('  V answers him: Johnny alone answers back, only V sees it', queued === 'johnny' && jvp.comments.at(-1)?.by === 'johnny' && jvp.comments.at(-1).toV && jvp.comments.at(-1).onlyV, `${queued} ${JSON.stringify(jvp.comments.at(-1))}`);
    // EDGEweb's C3 run of 2026-12-30, step 15: someone else's comment between Johnny's and V's reply.
    const queuedFor = (p) => poster.replies.filter((r) => r.post === p.id).map((r) => r.by).join();
    ust.npcComment(jvp.id, 'judy', 'Get some sleep, V.');
    ust.comment(jvp.id, 'Whatever you say, chrome-dome.');
    poster.onV({ post: jvp.id });
    const between = queuedFor(jvp);
    check("  V still talking with him after Judy's comment in between: Johnny alone answers, and V's words are marked as his", between === 'johnny' && jvp.comments.at(-1).toJohnny === true, `${between} ${JSON.stringify(jvp.comments.at(-1))}`);
    answers = [JSON.stringify({ text: 'Wow. Original.' })];
    await poster.tick();
    uasks.length = 0;
    answers = [JSON.stringify({ text: 'Night, V.' })];
    await poster.comment(rosterJ.find((a) => a.id === 'judy'), jvp);
    const jq2 = uasks.find((x) => x.model !== 'haiku');
    check("  no one else reads V's words to Johnny either", !!jq2 && !jq2.context.comments.some((c) => /chrome-dome|Shut up, Johnny/.test(c.text)), JSON.stringify(jq2?.context?.comments));
    const jvp2 = ust.newPost('Coffee. Then work.');
    ust.npcComment(jvp2.id, 'johnny', 'Coffee. The poison of choice.', { onlyV: true });
    ust.npcComment(jvp2.id, 'judy', 'Same here.');
    ust.comment(jvp2.id, 'Ha, figures.');
    poster.onV({ post: jvp2.id });
    const toJudy = queuedFor(jvp2);
    ust.comment(jvp2.id, 'Silverhand, you are not helping.');
    poster.onV({ post: jvp2.id });
    const named = poster.replies.filter((r) => r.post === jvp2.id && r.by === 'johnny').length;
    check('  a reply after someone else, not naming him: to them; naming him: to Johnny', toJudy === 'judy' && !jvp2.comments.find((c) => c.text === 'Ha, figures.').toJohnny && named === 1 && jvp2.comments.at(-1).toJohnny === true, `${toJudy} ${named}`);
    poster.replies.length = 0;
    G.johnnyChance = 0;
    const silent = poster.johnnyCanTalk() || (await poster.johnnyComments({ force: true }));
    check('  his chance at 0: he says nothing', !silent);
    G.secondCheck = true;
    const allPassed = Object.fromEntries(storyJ.points.map((p) => [p.id, 1]));
    const endWords = SP.forbiddenFor(poster.words, allPassed);
    check('the words no story point reaches (Mikoshi): never sayable, even with every point passed', SP.leaks('Meet me at Mikoshi.', endWords).includes('Mikoshi') && !endWords.has('Takemura'), [...endWords].join(' '));
  }
  const jc0 = H.journalCalls;
  // A late save: the heist done (Jackie dies), Jackie's second contact, Hanako and Vik met, Kerry not (yet).
  const early = H.journal;
  H.journal = {
    entries: { ...early.entries, 'quests/main_quest/prologue/q005_heist': { state: 'Succeeded', at: 1029600 }, 'quests/main_quest/act_01/q101_resurrection': { state: 'Succeeded', at: 1625295 }, 'quests/meta/02_sickness': { state: 'Active', at: 5959802 }, 'quests/main_quest/act_01/q103_warhead': { state: 'Failed', at: 2000000 } },
    codex: ['v_corpo_f', 'judy_alvarez', 'jackie_welles', 'panam_palmer', 'viktor'],
    codexEp1: ['hanako_arasaka'],
    contacts: { judy: true, jackie: true, jackie_dead: true, panam: true, takemura: true },
  };
  H.setWorld(false);
  drain();
  H.setWorld(true);
  await waitMsg(l, (m) => m.t === 'app-event' && m.event === 'changed', 6000);
  check('  a read is a few hundred calls, not thousands', H.journalCalls - jc0 < 500 && c2logs.some((x) => x.startsWith('The story: corpo, feminine, 5 of')), `${H.journalCalls - jc0} calls; ${c2logs.filter((x) => x.startsWith('The story')).join(' | ')}`);
  ws = await winMsg({ type: 'hello' }, (m) => m.type === 'state');
  check('a late save: more story points (done, and started even when failed), Jackie gone, Johnny in V\'s head (relic passed)', ws?.story?.points === 5 && ws.story.gone.join() === 'Jackie Welles' && ws.story.met.includes('Hanako Arasaka') && ws.story.met.includes('Viktor Vektor') && ws.story.met.includes('Johnny Silverhand') && !ws.story.met.includes('Kerry Eurodyne'), JSON.stringify(ws?.story));
  f = await callApp('feed');
  check('  Jackie leaves the chooms strip; Vik joins You Might Already Know', !f.chooms.some((a) => a.id === 'jackie') && f.suggestions.some((a) => a.id === 'viktor') && !f.suggestions.some((a) => a.id === 'jackie'), `${f.chooms.map((a) => a.id)} | ${f.suggestions.map((a) => a.id)}`);
  p = await callApp('profile', 'jackie');
  fail = await callApp('send', 'jackie', 'Miss you, choom.').then(() => null, (e) => e.message);
  t = await callApp('thread', 'jackie');
  check("  Jackie's profile: remembered, his messages kept, no new ones", p.relation.alive === false && !p.relation.canMessage && fail === 'They are gone.' && t.messages.length >= 3, `${JSON.stringify(p.relation)} ${fail}`);
  s = await callApp('search', 'han');
  fail = await callApp('profile', 'kerry').then(() => null, (e) => e.message);
  check('  Hanako found by search; Kerry, not met in this save, is not', s.results.some((a) => a.id === 'hanako') && fail === 'No such account.', `${s.results.map((a) => a.id)} ${fail}`);
  // A history begun in this late save: the seed is dated after Jackie's death, so none of his
  // hand-written posts, comments or messages show, and his unread message counts for nothing.
  H.setWorld(false);
  H.facts.chooms_playthrough = 0;
  const timeBefore = H.time;
  H.time = 1100000; // after the heist (1029600)
  drain();
  H.setWorld(true);
  await waitMsg(l, (m) => m.t === 'app-event' && m.event === 'changed', 6000);
  const lateF = await callApp('feed');
  const lateT = await callApp('threads');
  const lateJ = await callApp('thread', 'jackie');
  const lateS = await callApp('state');
  const lateDive = (await callApp('profile', 'judy')).posts;
  check('  a history begun after Jackie died: no seed post, comment or message of his, no badge for it', !lateF.posts.some((x) => x.by.id === 'jackie') && !lateT.threads.some((t) => t.with.id === 'jackie') && lateJ.messages.length === 0 && lateS.badge === lateT.requests.length + lateT.threads.reduce((n, t) => n + t.unread, 0) && !lateDive.some((x) => /Night dive/.test(x.text)), JSON.stringify({ feed: lateF.posts.map((x) => x.by.id), threads: lateT.threads.map((t) => t.with.id), msgs: lateJ.messages.length, badge: lateS.badge }));
  H.setWorld(false);
  H.facts.chooms_playthrough = pid;
  H.time = timeBefore;
  drain();
  H.setWorld(true);
  await waitMsg(l, (m) => m.t === 'app-event' && m.event === 'changed', 6000);
  // The journal read again every few minutes, not every tick.
  const jc = H.journalCalls;
  await wait(6000);
  check('  the journal is not read again on every tick', H.journalCalls === jc, `${H.journalCalls - jc} calls in 6 s`);
  // A codex that cannot be read: the feed still shows, the reason is logged once.
  H.journalFail = true;
  H.setWorld(false);
  drain();
  H.setWorld(true);
  await wait(7000);
  f = await callApp('feed').catch(() => null);
  const failLogs = c2logs.filter((x) => x.startsWith('Could not read the journal')).length;
  check('a journal that cannot be read: the feed still shows, logged once', !!f && failLogs === 1, `${failLogs} logs`);
  H.journalFail = false;
  // Back to the early save: Jackie alive again, Vik and Hanako unknown again.
  H.journal = early;
  H.setWorld(false);
  drain();
  H.setWorld(true);
  await waitMsg(l, (m) => m.t === 'app-event' && m.event === 'changed', 6000);
  f = await callApp('feed');
  p = await callApp('profile', 'jackie');
  fail = await callApp('profile', 'hanako').then(() => null, (e) => e.message);
  check('an earlier save again: Jackie back among the chooms, Hanako unknown again', f.chooms.some((a) => a.id === 'jackie') && p.relation.alive && fail === 'No such account.', `${f.chooms.map((a) => a.id)} ${fail}`);
  // Two playthroughs whose stories were both read already (the C2 test's step 9 on 2026-11-21):
  // switching between them changes no story, but the open window must still be told, and the
  // log names the story of each load.
  const late = { entries: { ...early.entries, 'quests/main_quest/prologue/q005_heist': { state: 'Succeeded', at: 1029600 } }, codex: ['v_corpo_m', 'jackie_welles'], codexEp1: [], contacts: { jackie: true, jackie_dead: true } };
  const switchTo = async (pidTo, journal) => {
    H.setWorld(false);
    H.facts.chooms_playthrough = pidTo;
    H.journal = journal;
    drain();
    fromWin.length = 0;
    H.setWorld(true);
    await waitMsg(l, (m) => m.t === 'app-event' && m.event === 'changed', 6000);
    for (let i = 0; i < 40 && !fromWin.some((m) => m.type === 'state'); i++) await wait(25);
    return fromWin.filter((m) => m.type === 'state').at(-1);
  };
  await switchTo(pid2, late);
  await switchTo(pid, early);
  const nLogs = c2logs.filter((x) => x.startsWith('The story')).length;
  ws = await switchTo(pid2, late);
  check('back to a playthrough whose story was read already: the window is told, without asking', ws?.story?.body === 'masculine' && ws.story.points === 2, JSON.stringify(ws?.story));
  ws = await switchTo(pid, early);
  check('  and back again; each load logs its story', ws?.story?.body === 'feminine' && ws.story.points === 1 && c2logs.filter((x) => x.startsWith('The story')).length === nLogs + 2, `${JSON.stringify(ws?.story)} ${c2logs.filter((x) => x.startsWith('The story')).slice(-2).join(' | ')}`);
  console.log = logBefore;

  // Media addresses, by themselves: they end, they stay inside the package's folder.
  const { Bridge } = await import(pathToFileURL(join(PKG, 'server', 'bridge.mjs')).href);
  const fakeApps = { list: [{ id: 'chooms', name: 'Chooms!', package: 'chooms', entry: 'index.html', icon: null }], get: (id) => fakeApps.list.find((a) => a.id === id) };
  const sent = [];
  const fakeService = { connect: async () => ({ $on: () => {}, $with: () => ({ mobile: async () => ({ a: { $media: 'people/judy/../../edgemobile/settings.json' }, b: { $media: '../edgemobile/phones.json' }, c: { $media: 'C:/Windows/win.ini' }, d: { $media: personPath } }) }) }) };
  const personPath = JSON.parse(readFileSync(join(dataDir, '..', 'chooms', 'settings.json'), 'utf8')).people.judy.portrait;
  const br = new Bridge({ apps: fakeApps, service: fakeService, dataDir, send: (c, m) => sent.push(m), screens: () => [], mediaMs: 300 });
  await br.call({ local: true }, { id: 1, app: 'chooms', call: 'x', args: [] });
  const v = sent[0].value;
  check('a media path that leaves the package\'s folder gives nothing', v.a === null && v.b === null && v.c === null && /^\/media\//.test(v.d?.url ?? ''), JSON.stringify(v));
  const tok = v.d.url.slice('/media/'.length);
  const okNow = !!br.media(tok);
  await wait(400);
  check('  and a media address ends', okNow && br.media(tok) === null);

  // An app unpacked while the game runs, then removed.
  const extra = join(appsRoot, 'mobile-apps', 'test-app');
  mkdirSync(extra, { recursive: true });
  writeFileSync(join(extra, 'index.html'), '<!doctype html><title>t</title>');
  writeFileSync(join(extra, 'mobile-app.json'), JSON.stringify({ id: 'test-app', name: 'Test app', entry: 'index.html' }));
  let am = await waitMsg(l, (m) => m.t === 'apps' && m.apps.some((a) => a.id === 'test-app'), 5000);
  check('an app unpacked while the game runs shows', !!am);
  rmSync(extra, { recursive: true, force: true });
  am = await waitMsg(l, (m) => m.t === 'apps' && !m.apps.some((a) => a.id === 'test-app'), 5000);
  check('  and goes when removed', !!am);

  // In Chrome: the shell opens Chooms! in its sandboxed frame. The loading screen at the main
  // menu, then the feed once a save is loaded.
  const shots = join(OUT, 'shots');
  mkdirSync(shots, { recursive: true });
  const shoot = (out, script, waitMs = '2500', w = '390', hgt = '845') => new Promise((resolve) => {
    const proc = spawn(process.execPath, [join(HERE, 'shot.mjs'), `${base}/#s=${ls}`, join(shots, out), w, hgt, script, waitMs], { stdio: ['ignore', 'pipe', 'inherit'] });
    let outText = '';
    proc.stdout.on('data', (d) => (outText += d));
    proc.on('exit', () => resolve(outText));
  });
  // The icon comes once the shell has connected, which takes longer on a busy PC: wait up to 10 s.
  const OPEN = `(async () => { let b; for (let i = 0; i < 50 && !(b = document.querySelector('[data-app="chooms"]')); i++) await new Promise(r => setTimeout(r, 200)); if (!b) return 'no icon'; b.click(); await new Promise(r => setTimeout(r, 3500)); const f = document.getElementById('appFrame'); let reach = 'blocked'; try { reach = f.contentDocument ? 'reached' : 'blocked'; } catch { reach = 'blocked'; } return reach; })()`;
  // First with Chooms!'s package switched off: the loading screen stays, and says why.
  answered.length = 0;
  H.services.chooms = { mobile: (req) => { answered.push(req.call); throw new Error('chooms is not running'); } };
  let out = await shoot('c1-loading.png', OPEN);
  check('in Chrome: the app runs in its frame and asks its package (scripts load under the sandbox)', answered.includes('state'), answered.join(','));
  check("  the shell cannot reach into the app's frame", /"blocked"/.test(out), out.trim().split('\n')[0]);
  H.services.chooms = { mobile: (req) => (answered.push(req.call), svc.mobile(req)) };
  answered.length = 0;
  // Then the feed, and a walk through the screens with real clicks: Judy's profile, the DMs, Jackie's thread.
  process.env.SHOT_STEPS = JSON.stringify([
    { click: [140, 457], wait: 1500, shot: 'c1-profile.png' },
    { click: [272, 790], wait: 1500, shot: 'c1-dms.png' },
    { click: [195, 250], wait: 1500, shot: 'c1-thread.png' },
    { click: [350, 790], wait: 1500, shot: 'c1-me.png' },
    { click: [117, 790], wait: 1500, shot: 'c1-search.png' },
    { click: [195, 96], type: 'ju', wait: 800, shot: 'c1-search-ju.png' },
  ]);
  out = await shoot('c1-feed.png', OPEN, '2500');
  delete process.env.SHOT_STEPS;
  // The home screen with its apps, and the phone in the game (EDGEphone's window, its screen
  // pointed here) opening Chooms! with a click.
  await shoot('c1-home.png', '');

  // The share card (chooms/mobile/card.js), drawn in Chrome with the theme's colours and fonts:
  // a post with a photo (cropped to a square) and a long one, which stays within 1920 pixels.
  const shell = pathToFileURL(join(PKG, 'shell')).href;
  const cardPage = join(OUT, 'card-test.html');
  // The fonts the card uses, inline: Chrome will not load fonts from file:// (the app gets them
  // from EDGEmobile's server, with CORS).
  const face = (family, weight, file) => `@font-face{font-family:"${family}";font-weight:${weight};src:url(data:font/woff2;base64,${readFileSync(join(PKG, 'shell', 'fonts', file)).toString('base64')}) format("woff2")}`;
  const faces = [face('Chakra Petch', 700, 'chakra-petch-latin-700-normal.woff2'), face('Rajdhani', 500, 'rajdhani-latin-500-normal.woff2'), face('JetBrains Mono', 500, 'jetbrains-mono-latin-500-normal.woff2')].join('');
  writeFileSync(cardPage, `<!doctype html><html data-theme="nightcity"><head><meta charset="utf-8">
<link rel="stylesheet" href="${shell}/theme/tokens.css"><link rel="stylesheet" href="${shell}/theme/nc.css"><link rel="stylesheet" href="${shell}/theme/themes.css">
<style>${faces}body{margin:0;background:#000}img{display:block}</style>
<script src="${pathToFileURL(join(REPO, 'chooms', 'mobile', 'card.js')).href}"></script></head><body></body></html>`);
  const CARD = `(async () => {
    const pic = (w, h, c) => { const k = document.createElement('canvas'); k.width = w; k.height = h; const x = k.getContext('2d'); x.fillStyle = c; x.fillRect(0, 0, w, h); x.fillStyle = '#fff'; x.fillRect(w / 2 - 40, h / 2 - 40, 80, 80); return k.toDataURL(); };
    const by = { id: 'judy', name: 'Judy Alvarez', handle: 'judy.a', tag: 'BD editor', color: 'var(--cyan)', initials: 'JA', avatar: { url: pic(300, 300, '#356') } };
    const a = await choomsCard({ id: 'p1', by, ago: '12m', text: 'Night dive at Laguna Bend. Water\\'s still, city\\'s loud. Some places you just gotta see with your own eyes.', image: { url: pic(1600, 900, '#a35') }, likes: 1184, comments: 4 });
    const b = await choomsCard({ id: 'p2', by: { ...by, avatar: null }, ago: '3h', text: 'word '.repeat(400), image: { url: pic(900, 1600, '#3a5') }, likes: 2, comments: 0 });
    const size = async (f) => { const i = await createImageBitmap(f); return [i.width, i.height]; };
    const img = new Image(); img.src = URL.createObjectURL(a); document.body.append(img); await img.decode();
    const url = (x) => new Promise((r) => { const fr = new FileReader(); fr.onload = () => r(fr.result); fr.readAsDataURL(x); });
    return JSON.stringify({ a: await size(a), b: await size(b), type: a.type, name: a.name, png: [await url(a), await url(b)] });
  })()`;
  const cardOut = await new Promise((resolve) => {
    const proc = spawn(process.execPath, [join(HERE, 'shot.mjs'), pathToFileURL(cardPage).href, join(OUT, 'card-page.png'), '1080', '1500', CARD, '1500'], { stdio: ['ignore', 'pipe', 'inherit'] });
    let o = '';
    proc.stdout.on('data', (d) => (o += d));
    proc.on('exit', () => resolve(o));
  });
  const cardRes = (() => { try { return JSON.parse(JSON.parse(cardOut.match(/"\{.*\}"/)?.[0] ?? 'null')); } catch { return null; } })();
  cardRes?.png?.forEach((d, i) => writeFileSync(join(shots, `share-card-${i + 1}.png`), Buffer.from(d.split(',')[1], 'base64')));
  check('the share card: a 1080-pixel-wide PNG, a long post within 1920 pixels', cardRes?.type === 'image/png' && cardRes.a[0] === 1080 && cardRes.a[1] >= 1080 && cardRes.a[1] <= 1920 && cardRes.b[0] === 1080 && cardRes.b[1] <= 1920, cardOut.trim().split('\n').slice(0, 2).join(' | '));
  const phoneWin = pathToFileURL(join(REPO, 'edgephone', 'window.html')).href;
  const POINT = `(() => { const f = document.getElementById('screen'); f.src = ${JSON.stringify(`${base}/#s=`)} + ${JSON.stringify(ls)}; f.hidden = false; document.getElementById('wait').hidden = true; return 'ok'; })()`;
  process.env.SHOT_STEPS = JSON.stringify(JSON.parse(process.env.GAME_STEPS || '[]'));
  await new Promise((resolve) => {
    const proc = spawn(process.execPath, [join(HERE, 'shot.mjs'), phoneWin, join(shots, 'c1-game-home.png'), '352', '720', POINT, '4000'], { stdio: 'inherit' });
    proc.on('exit', resolve);
  });
  delete process.env.SHOT_STEPS;
  check('  once a save is loaded, it shows the feed', answered.includes('feed'), answered.join(','));

  // C3 through the running package (after the screenshots, so they show C1's feed): Post now
  // from the settings window, first with no REDagent, then with a stand-in that answers.
  const winWait = async (send, pred, ms = 6000) => { fromWin.length = 0; H.chan.chooms.toMod(send); for (let i = 0; i < ms / 50; i++) { const m = fromWin.find(pred); if (m) return m; await wait(50); } return null; };
  const said = (m) => m.type === 'note' || m.type === 'error';
  H.asks.length = 0;
  let wm = await winWait({ type: 'post-now', who: 'judy' }, said);
  check('C3 in the package: Post now with no REDagent says so', wm?.type === 'error' && /REDagent is not running/.test(wm.text), wm?.text);
  const blockedState = await winWait({ type: 'hello' }, (m) => m.type === 'posting');
  check('  and the window has the reason for under the Post now button, not only at the top', /REDagent is not running/.test(blockedState?.blocked ?? ''), blockedState?.blocked);
  H.agent = async (prompt, o) => (o.model === 'haiku' ? { text: '{"leak": false}', cost: 0.0004 } : { text: JSON.stringify({ text: `Test post ${H.asks.length}: Kabuki at night.` }), cost: 0.012 });
  wm = await winWait({ type: 'post-now', who: 'judy' }, said);
  f = await callApp('feed');
  // The hand-written posts are dated after this older save, so the new one is found by its words.
  const tp = f.posts.find((x) => /^Test post/.test(x.text));
  const sq = H.asks.find((x) => x.model === 'sonnet');
  check('  with REDagent: Judy posts, asked with no tools, Sonnet, where V is (Little China, Watson)', wm?.type === 'note' && tp?.by.id === 'judy' && sq?.tools === false && sq.context.now.district === 'Watson' && sq.context.now.area === 'Little China', `${wm?.text} | ${tp?.by.id} ${JSON.stringify(sq?.context?.now)}`);
  const ps = await winWait({ type: 'hello' }, (m) => m.type === 'posting');
  check("  the window: the log with its cost, today's spending against the $2 cap, the next check", ps?.cap === 2 && ps.log[0]?.name === 'Judy Alvarez' && ps.log[0].cost > 0.012 && ps.spent > 0.012 && /next check is in \d+ min, in Watson/.test(ps.status), JSON.stringify({ status: ps?.status, log: ps?.log?.[0] }));
  const jpost = tp.id;
  await callApp('comment', jpost, 'Looks good, Judy.');
  let pv = null;
  for (let i = 0; i < 40; i++) {
    pv = await callApp('post', jpost);
    if (pv.commentList.at(-1)?.by.id === 'judy') break;
    await wait(250);
  }
  check('  V comments on it: Judy answers within the reply delay', pv?.commentList.at(-1)?.by.id === 'judy', JSON.stringify(pv?.commentList?.map((c) => c.by.id)));
  wm = await winWait({ type: 'post-now', who: 'maelstrom' }, said);
  const wm2 = await winWait({ type: 'post-now', who: 'aldecaldos' }, said);
  check('  a gang on its turf posts (Maelstrom in Watson); one off it does not (the Aldecaldos)', wm?.type === 'note' && wm2?.type === 'error' && /did not post/.test(wm2.text), `${wm?.text} | ${wm2?.text}`);
  H.chan.chooms.toMod({ type: 'general', values: { dailyCapUsd: 0.01 } });
  wm = await winWait({ type: 'post-now' }, said);
  check('  the cap reached: no question asked, and the window says so', wm?.type === 'error' && /reached the cap/.test(wm.text), wm?.text);
  H.chan.chooms.toMod({ type: 'general', values: { dailyCapUsd: 2 } });
  H.menu = true;
  H.emitState();
  wm = await winWait({ type: 'post-now' }, said);
  check('  a menu open: Chooms! waits', wm?.type === 'error' && /menu/.test(wm.text), wm?.text);
  H.menu = false;
  H.emitState();

  // C4 through the package: the window says whether the photos' key is set, and Set the key opens
  // REDnode's Key request; then Judy's photo post (her portrait and place from the window, above)
  // gets its picture from the stand-in, shown on the phone; an older save drops it with its file.
  const ik = await winWait({ type: 'image-key' }, (m) => m.type === 'image-key');
  H.keys.gemini = 'gk-test';
  const ik2 = await winWait({ type: 'image-key' }, (m) => m.type === 'image-key');
  const keyAsks0 = H.keyAsks.length;
  const ik3 = await winWait({ type: 'image-key-ask' }, (m) => m.type === 'image-key');
  check("C4 in the package: the window says whether the photos' key is set (Nano Banana 3 by default), and Set the key opens REDnode's Key request, saying what is sent", ik?.set === false && ik.model === 'Nano Banana 3' && ik.service === 'Google Gemini' && ik2?.set === true && ik3?.set === true && H.keyAsks.length === keyAsks0 + 1 && H.keyAsks.at(-1).service === 'gemini' && /person's images/.test(H.keyAsks.at(-1).reason), JSON.stringify({ ik, ik2, asks: H.keyAsks.slice(keyAsks0) }));
  H.chan.chooms.toMod({ type: 'general', values: { weightText: 0, weightSelfie: 100, weightActivity: 0, placeGapDays: 0 } });
  await wait(100);
  const agentWas = H.agent;
  H.agent = async (prompt, o) => (o.model === 'haiku' ? { text: '{"leak": false}', cost: 0.0004 } : { text: JSON.stringify({ text: 'Back room at Lizzies.', scene: 'Judy in the back room at Lizzies, editing a BD, pink light.' }), cost: 0.012 });
  imageSay = geminiOk;
  imageReqs.length = 0;
  wm = await winWait({ type: 'post-now', who: 'judy' }, said, 10000);
  f = await callApp('feed');
  const photoPost = f.posts.find((x) => x.text === 'Back room at Lizzies.');
  const choomsData = join(dataDir, '..', 'chooms');
  const pidNow = H.facts.chooms_playthrough;
  const picDir = join(choomsData, 'images', String(pidNow));
  const picsBefore = existsSync(picDir) ? fs.readdirSync(picDir) : [];
  check('  a photo post through the package: the picture from the chosen model with the player\'s key, kept in the data folder, shown on the phone', wm?.type === 'note' && imageReqs.length === 1 && imageReqs[0].headers['x-goog-api-key'] === 'gk-test' && /^\/media\//.test(photoPost?.image?.url ?? '') && picsBefore.length === 1, JSON.stringify({ wm: wm?.text, reqs: imageReqs.length, image: photoPost?.image, picsBefore }));
  const timeWas = H.time;
  H.setWorld(false);
  H.time = timeWas - 60;
  drain();
  H.setWorld(true);
  await waitMsg(l, (m) => m.t === 'app-event' && m.event === 'changed', 6000);
  await wait(300);
  const picsAfter = existsSync(picDir) ? fs.readdirSync(picDir) : [];
  f = await callApp('feed');
  check('  an older save drops the photo post, and its picture with it', !f.posts.some((x) => x.text === 'Back room at Lizzies.') && picsAfter.length === 0, JSON.stringify({ picsAfter }));
  H.agent = agentWas;
  H.time = timeWas;
  delete H.keys.gemini;
  H.chan.chooms.toMod({ type: 'general', values: { weightText: 40, weightSelfie: 45, weightActivity: 15, placeGapDays: 1 } });
  await wait(100);

  // Fights, as REDnode 0.73.0 sends them (#61): V and a companion down two Tyger Claws, one sent
  // only by its TweakDB id; someone else's kill and a person of no gang do not count. The fight is
  // logged when combat ends, and the Tyger Claws' next question carries it.
  const tdbId = (p) => `0x${createHash('sha1').update(p).digest('hex').slice(0, 16).toUpperCase()}`;
  // REDnode 0.73.0 sends "left combat" once per new player puppet (each load) with no fight before
  // it, and a person placed already down sends npcDowned with by "none": neither logs a fight.
  fromWin.length = 0;
  H.fire('npcDowned', { entity: '900', record: 'Character.tyger_claws_gang', affiliation: 'Factions.TygerClaws', killed: true, by: 'none', byPlayer: false });
  H.fire('combat', { inCombat: false });
  await wait(500);
  check('fights: "left combat" after a load with no fight, and a person placed already down, log nothing', !fromWin.some((m) => m.type === 'posting' && m.log?.some((l) => l.what === 'fight')));
  H.fire('combat', { inCombat: true });
  H.fire('npcDowned', { entity: '901', record: 'Character.tyger_claws_gang', affiliation: 'Factions.TygerClaws', killed: true, by: 'player', byPlayer: true });
  H.fire('npcDowned', { entity: '902', record: '0x00000012AB34CD56', affiliation: tdbId('Factions.TygerClaws'), killed: false, by: 'companion', byPlayer: true });
  H.fire('npcDowned', { entity: '903', affiliation: 'Factions.TygerClaws', killed: true, by: 'other', byPlayer: false });
  H.fire('npcDowned', { entity: '904', affiliation: 'Factions.NCPD', killed: true, by: 'player', byPlayer: true });
  await wait(500);
  fromWin.length = 0;
  H.fire('combat', { inCombat: false });
  let fl = null;
  for (let i = 0; i < 60 && !fl; i++) {
    fl = fromWin.find((m) => m.type === 'posting' && m.log[0]?.what === 'fight');
    if (!fl) await wait(50);
  }
  check('fights in the package: two Tyger Claws downed by V (one known by its TweakDB id), logged when combat ends; others\' kills and no gang do not count', fl?.log[0].name === 'Tyger Claws' && /in Watson: 2 of theirs downed, 1 killed/.test(fl.log[0].note), JSON.stringify(fl?.log?.[0]));
  H.asks.length = 0;
  wm = await winWait({ type: 'post-now', who: 'tygerclaws' }, said);
  const tq = H.asks.find((x) => x.model === 'sonnet');
  check("  the Tyger Claws' post is asked with the fight", wm?.type === 'note' && tq?.context?.fightsWithV?.[0]?.downed === 2, JSON.stringify(tq?.context?.fightsWithV));
  // A gang's bundled profile picture (content/) is its avatar in the app; one with none keeps its initials.
  f = await callApp('feed');
  const tcp = f.posts.find((x) => x.by.id === 'tygerclaws');
  const mp = f.posts.find((x) => x.by.kind === 'gang' && x.by.id !== 'tygerclaws') ?? { by: { avatar: null } };
  check('  a gang with a bundled profile picture shows it; others keep their initials', /^\/media\//.test(tcp?.by.avatar?.url ?? '') && !mp.by.avatar, JSON.stringify(tcp?.by));

  // Johnny Silverhand in the package: a save past relic (Playing for Time). Post now makes him
  // comment under V's post, shown apart, never counted or liked; V answers him and he alone
  // answers back; he has no profile and no search result.
  ws = await switchTo(pid, { ...early, entries: { ...early.entries, 'quests/main_quest/prologue/q005_heist': { state: 'Succeeded', at: 1029600 }, 'quests/main_quest/act_01/q101_resurrection': { state: 'Succeeded', at: 1625295 } } });
  H.chan.chooms.toMod({ type: 'general', values: { johnnyChance: 0 } });
  const vpost = await callApp('newPost', 'Johnny test: back at the megabuilding.');
  // The first answer from those who follow V comes on the mod's next tick; a second one waits 15 s more.
  for (let i = 0; i < 40 && !(await callApp('post', vpost.id)).commentList.length; i++) await wait(250);
  H.chan.chooms.toMod({ type: 'general', values: { johnnyChance: 100 } });
  const pst = await winWait({ type: 'hello' }, (m) => m.type === 'posting');
  H.asks.length = 0;
  wm = await winWait({ type: 'post-now', who: 'johnny' }, said);
  pv = await callApp('post', vpost.id);
  const jcv = pv.commentList.find((c) => c.onlyV);
  check("Johnny in the package: met at relic; Post now makes him comment under V's post, shown apart, not counted, with no likes", ws?.story?.met.includes('Johnny Silverhand') && pst?.who.some((a) => a.id === 'johnny') && wm?.type === 'note' && jcv?.by.id === 'johnny' && !('likes' in jcv) && pv.comments === pv.commentList.length - 1 && H.asks.some((x) => x.model === 'haiku'), JSON.stringify({ wm: wm?.text, comments: pv?.comments, list: pv?.commentList?.map((c) => [c.by.id, !!c.onlyV]) }));
  await callApp('comment', vpost.id, 'Nobody asked you, Johnny.');
  let after = [];
  for (let i = 0; i < 40; i++) {
    pv = await callApp('post', vpost.id);
    after = pv.commentList.slice(pv.commentList.findLastIndex((c) => c.by.id === 'v') + 1);
    if (after.length) break;
    await wait(250);
  }
  const likeFail = jcv ? await callApp('likeComment', vpost.id, jcv.id, true).then(() => null, (e) => e.message) : null;
  const profFail = await callApp('profile', 'johnny').then(() => null, (e) => e.message);
  s = await callApp('search', 'john');
  const jperson = await winWait({ type: 'person', person: 'johnny' }, (m) => m.type === 'person' && m.id === 'johnny');
  check('  V answers him: he alone answers back; his comments cannot be liked; no profile, no search result; in the settings window, a portrait only', after.length === 1 && after[0].onlyV && likeFail === 'No such comment.' && profFail === 'No such account.' && !s.results.some((a) => a.id === 'johnny') && jperson?.engram === true, JSON.stringify({ after: after.map((c) => c.by.id), likeFail, profFail, search: s.results.map((a) => a.id) }));
  H.chan.chooms.toMod({ type: 'general', values: { johnnyChance: 25 } });

  // Logos from the game (logos.mjs): gangs' and corporations' profile pictures read from the
  // player's own game through REDbridge. A stand-in atlas of three parts on an 8 by 8 texture in
  // four colours; nothing from the game is used here.
  const PNG = await import(pathToFileURL(join(CHOOMS, 'png.mjs')).href);
  {
    // The reader takes every row filter a PNG writer may use: rows written with filters 0 to 4.
    const W = 5, Hh = 5, px = Buffer.alloc(W * Hh * 4);
    for (let i = 0; i < px.length; i++) px[i] = (i * 37 + (i >> 3) * 11) & 0xff;
    const stride = W * 4, raw = Buffer.alloc((stride + 1) * Hh);
    for (let y = 0; y < Hh; y++) {
      const f = y % 5;
      raw[y * (stride + 1)] = f;
      for (let x = 0; x < stride; x++) {
        const cur = px[y * stride + x], a = x >= 4 ? px[y * stride + x - 4] : 0, b = y ? px[(y - 1) * stride + x] : 0, c = y && x >= 4 ? px[(y - 1) * stride + x - 4] : 0;
        const p = a + b - c, pa = Math.abs(p - a), pb = Math.abs(p - b), pc = Math.abs(p - c);
        const pred = [0, a, b, (a + b) >> 1, pa <= pb && pa <= pc ? a : pb <= pc ? b : c][f];
        raw[y * (stride + 1) + 1 + x] = (cur - pred) & 0xff;
      }
    }
    const { deflateSync } = await import('node:zlib');
    const one = PNG.encodePng({ width: W, height: Hh, data: px });
    // The same image with filtered rows: the plain encoding's signature and IHDR (33 bytes), this
    // IDAT (the reader does not check CRCs), and its IEND (12 bytes).
    const idat = deflateSync(raw);
    const len = Buffer.alloc(4);
    len.writeUInt32BE(idat.length);
    const back = PNG.decodePng(Buffer.concat([one.subarray(0, 33), len, Buffer.from('IDAT'), idat, Buffer.alloc(4), one.subarray(one.length - 12)]));
    const cut = PNG.crop(PNG.decodePng(one), 1, 2, 3, 9);
    check('logos: the PNG reader takes rows of every filter, and a crop is clipped to the image', back.data.equals(px) && cut.width === 3 && cut.height === 3 && cut.data.subarray(0, 4).equals(px.subarray((2 * W + 1) * 4, (2 * W + 1) * 4 + 4)));
  }
  const colour = [[220, 30, 40, 255], [30, 200, 60, 255], [40, 60, 220, 255], [250, 230, 20, 255]];
  const tex = Buffer.alloc(8 * 8 * 4);
  for (let y = 0; y < 8; y++) for (let x = 0; x < 8; x++) Buffer.from(colour[(y >> 2) * 2 + (x >> 2)]).copy(tex, (y * 8 + x) * 4);
  const uv = (l, t) => ({ $type: 'RectF', Left: l, Top: t, Right: l + 0.5, Bottom: t + 0.5 });
  const part = (name, r) => ({ $type: 'inkTextureAtlasMapper', clippingRectInUVCoords: r, partName: { $type: 'CName', $value: name } });
  const atlas = { Header: {}, Data: { RootChunk: { $type: 'inkTextureAtlas', slots: { Elements: [{ $type: 'inkTextureSlot', parts: [part('logo_maelstrom', uv(0, 0)), part('logo_tygerclaws', uv(0.5, 0)), part('logo_arasaka', uv(0.5, 0.5)), part('logo_valentinos', uv(0, 0.5))], texture: { DepotPath: { $type: 'ResourcePath', $value: 'base\\test\\logos.xbm' } } }] } } } };
  H.bridge = async (method, params) => {
    if (method === 'cr2w.toJson') return { path: params.path, json: JSON.stringify(atlas) };
    if (method === 'texture.toPng') {
      writeFileSync(params.outFile, PNG.encodePng({ width: 8, height: 8, data: tex }));
      return { file: params.outFile };
    }
    throw new Error(`no method ${method}`);
  };
  // Every other faction the roster names has no logo here (None); Valentinos' record is not read
  // at first (null), so it is tried again, and read on the second try.
  const roster = JSON.parse(readFileSync(join(CHOOMS, 'roster.json'), 'utf8')).accounts;
  H.tweak = Object.fromEntries(roster.filter((a) => a.faction || a.affiliations).map((a) => [`${a.faction ?? a.affiliations[0]}.iconPath`, 'None']));
  Object.assign(H.tweak, { 'Factions.Maelstrom.iconPath': 'logo_maelstrom', 'Factions.TygerClaws.iconPath': 'logo_tygerclaws', 'Factions.Arasaka.iconPath': 'logo_arasaka', 'Factions.Valentinos.iconPath': null });
  const startState = await winWait({ type: 'hello' }, (m) => m.type === 'state');
  const startWhy = /REDbridge is not installed/.test(startState?.logos?.why ?? '');
  H.bridgeAllowed = false;
  let lw = await winWait({ type: 'logos' }, (m) => m.type === 'state' && m.logos && !m.logos.reading && m.logos.why);
  check('logos: with no REDbridge at the start, and before the player allows it, the window says why; the initials stay', startWhy && /Allow "chooms" to use REDbridge/.test(lw?.logos.why ?? '') && lw?.logos.n === 0, JSON.stringify(lw?.logos));
  H.bridgeAllowed = true;
  H.bridgeCalls.length = 0;
  lw = await winWait({ type: 'logos' }, (m) => m.type === 'state' && m.logos && !m.logos.reading && m.logos.n > 0);
  const logoDir = join(dataDir, '..', 'chooms', 'logos');
  const mlogo = existsSync(join(logoDir, 'maelstrom.png')) ? PNG.decodePng(readFileSync(join(logoDir, 'maelstrom.png'))) : null;
  const alogo = existsSync(join(logoDir, 'arasaka.png')) ? PNG.decodePng(readFileSync(join(logoDir, 'arasaka.png'))) : null;
  check('  allowed: each logo cut from its atlas part, by its faction record; one the game has none for is left out, one not read stays to try', lw?.logos.n === 2 && lw.logos.of === 14 && lw.logos.none.includes('Kang Tao') && !lw.logos.none.includes('Valentinos') && !lw.logos.why && mlogo?.width === 4 && mlogo.data.subarray(0, 4).equals(Buffer.from(colour[0])) && alogo?.data.subarray(0, 4).equals(Buffer.from(colour[3])) && !existsSync(join(logoDir, 'atlas.tmp.png')), JSON.stringify(lw?.logos));
  // An account with a bundled picture (the Tyger Claws, in this test's content/) is not read from the
  // game or counted: its picture comes first anyway (the Scavengers' and Kang Tao's drawn marks, 2026-12-31).
  check('  an account with a bundled picture is neither read from the game nor counted', !existsSync(join(logoDir, 'tygerclaws.png')) && !lw?.logos.none.includes('Tyger Claws'), JSON.stringify(lw?.logos));
  s = await callApp('search', '');
  const av = (id) => s.results.find((a) => a.id === id)?.avatar?.url ?? null;
  check("  in the app: Maelstrom and Arasaka show their logos; the Tyger Claws' bundled picture comes first; Kang Tao keeps its initials", /^\/media\//.test(av('maelstrom') ?? '') && /^\/media\//.test(av('arasaka') ?? '') && av('tygerclaws') === tcp?.by.avatar?.url && av('kangtao') === null, JSON.stringify({ m: av('maelstrom'), a: av('arasaka'), t: av('tygerclaws'), k: av('kangtao') }));
  H.tweak['Factions.Valentinos.iconPath'] = 'logo_valentinos';
  lw = await winWait({ type: 'logos' }, (m) => m.type === 'state' && m.logos && !m.logos.reading && m.logos.n === 3);
  const calls = H.bridgeCalls.length;
  const lw2 = await winWait({ type: 'logos' }, (m) => m.type === 'state' && m.logos && !m.logos.reading);
  check('  the record not read is read on the next try; then asking again calls REDbridge no more, as every logo the game has is kept', lw?.logos.n === 3 && existsSync(join(logoDir, 'valentinos.png')) && H.bridgeCalls.length === calls && lw2?.logos.n === 3, `${H.bridgeCalls.length} calls, ${JSON.stringify(lw?.logos)}`);

  // M4: the sample app (Night City Now) with its real package, apps kept open, the home bar,
  // the home screen's pages, and the rest of the library (a test app that reports to a stand-in).
  console.log('\nM4');
  H.services['night-city-now'] = await import(pathToFileURL(join(REPO, 'samples', 'night-city-now', 'rednode', 'service.mjs')).href);
  const m4reports = [];
  H.services['m4-test'] = { mobile: (req) => (req.call === 'report' && m4reports.push(req.args), true) };
  cpSync(join(REPO, 'samples', 'night-city-now', 'mobile'), join(appsRoot, 'mobile-apps', 'night-city-now'), { recursive: true });
  cpSync(join(HERE, 'fixtures', 'm4-test'), join(appsRoot, 'mobile-apps', 'm4-test'), { recursive: true });
  const am4 = await waitMsg(l, (m) => m.t === 'apps' && m.apps.some((a) => a.id === 'night-city-now') && m.apps.some((a) => a.id === 'm4-test'), 5000);
  check('the sample app Night City Now and the test app show on the phone, the sample with its icon', !!am4 && am4.apps.find((a) => a.id === 'night-city-now').icon === '/apps/night-city-now/icon.svg');
  let nid = 5000;
  const callOf = async (app, call, ...args) => {
    const id = ++nid;
    l.send({ t: 'app-call', id, app, call, args });
    const m = await waitMsg(l, (x) => x.t === 'app-result' && x.id === id);
    if (!m) throw new Error('no answer');
    if (!m.ok) throw new Error(m.error);
    return m.value;
  };
  const nowAnswer = await callOf('night-city-now', 'now');
  check("Night City Now's package reads where V is: the top district, the game's time, the day and the rain", nowAnswer.inWorld === true && typeof nowAnswer.district === 'string' && nowAnswer.district.length > 0 && /^\d\d:\d\d$/.test(nowAnswer.time) && Number.isInteger(nowAnswer.day) && nowAnswer.rain === 'light', JSON.stringify(nowAnswer));
  let ncnRefused = 0;
  for (const [caller, app] of [[{ id: 'some-mod' }, 'night-city-now'], [{ id: 'edgemobile' }, 'chooms']]) {
    H.callers['night-city-now'] = caller;
    try { await H.services['night-city-now'].mobile({ app, call: 'now', args: [] }); } catch { ncnRefused++; }
  }
  H.callers['night-city-now'] = null;
  check('  it answers EDGEmobile for its own app only', ncnRefused === 2);
  l.got.length = 0;
  await callOf('night-city-now', 'looked');
  const badgeMsg = await waitMsg(l, (m) => m.t === 'apps' && m.apps.find((a) => a.id === 'night-city-now')?.badge === 0, 3000);
  check('  looked: its badge goes (the package\'s badge event reaches the phone)', !!badgeMsg);
  // Two apps open on one screen: the one opened first still hears its package.
  l.send({ t: 'app-open', app: 'night-city-now' });
  l.send({ t: 'app-open', app: 'chooms' });
  const moved = await waitMsg(l, (m) => m.t === 'app-event' && m.app === 'night-city-now' && m.event === 'moved', 9000);
  check('an app kept open behind another still gets its package\'s events (Night City Now: where V is)', !!moved && moved.data?.district === nowAnswer.district, JSON.stringify(moved?.data));
  l.send({ t: 'app-close', app: 'night-city-now' });
  l.send({ t: 'app-close', app: 'chooms' });

  // In Chrome, the phone in the game (127.0.0.1): apps in home screen order are chooms, m4-test,
  // night-city-now.
  // Each script waits for the icons (a slow run draws the home screen late) and reports an error
  // as { error } rather than nothing.
  const READY = `const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
    for (let i = 0; i < 100 && !document.querySelector('[data-app="night-city-now"]'); i++) await sleep(100);`;
  const M4 = `(async () => { try {
    ${READY}
    const r = {};
    const shownApp = () => document.getElementById('app').hidden ? null : document.getElementById('appFrame')?.dataset.app ?? null;
    const frames = () => document.querySelectorAll('#appFrames iframe').length;
    const bar = document.getElementById('homeBar');
    const pe = (type, x, y) => bar.dispatchEvent(new PointerEvent(type, { bubbles: true, clientX: x, clientY: y, pointerId: 7, pointerType: 'touch', isPrimary: true }));
    const swipe = (x0, y0, x1, y1) => { pe('pointerdown', x0, y0); pe('pointerup', x1, y1); };
    document.querySelector('[data-app="night-city-now"]').click(); await sleep(2500);
    r.opened = shownApp();
    swipe(320, 833, 120, 833); await sleep(600); r.left = shownApp();
    swipe(120, 833, 320, 833); await sleep(600); r.right = shownApp();
    r.frames2 = frames();
    swipe(195, 840, 195, 800); await sleep(300); r.up = shownApp(); r.kept = frames();
    document.querySelector('[data-app="chooms"]').click(); await sleep(400); r.back = shownApp(); r.framesBack = frames();
    bar.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowLeft', bubbles: true })); await sleep(600); r.arrow = shownApp();
    swipe(195, 833, 197, 834); await sleep(300); r.tap = shownApp();
    document.querySelector('[data-app="m4-test"]').click(); await sleep(3500); r.afterTest = shownApp(); r.frames3 = frames();
    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' })); await sleep(300); r.esc = shownApp();
    r.dotsHidden = document.getElementById('dots').hidden;
    return JSON.stringify(r);
  } catch (e) { return JSON.stringify({ error: String(e) }); } })()`;
  let m4out = await shoot('m4-home-bar.png', M4, '2500');
  let m4r = {};
  try { m4r = JSON.parse(JSON.parse(m4out.match(/script: (.*)/)?.[1] ?? '""')); } catch {}
  check('in Chrome: an app opens from its icon', m4r.opened === 'night-city-now', m4out.split('\n')[0]);
  check('  a swipe to the left along the home bar: the next app, cycling to the first; to the right: back', m4r.left === 'chooms' && m4r.right === 'night-city-now', JSON.stringify(m4r));
  check('  both stay open (two frames)', m4r.frames2 === 2);
  check('  a swipe up: home, with the apps kept open', m4r.up === null && m4r.kept === 2);
  check('  an app opened again comes back from its kept frame (no new frame)', m4r.back === 'chooms' && m4r.framesBack === 2);
  check('  the arrow keys on the home bar: the previous app, cycling to the last', m4r.arrow === 'night-city-now');
  check('  a tap on the home bar: home', m4r.tap === null);
  check('  the library\'s open(): the test app opened Night City Now; three apps open', m4r.afterTest === 'night-city-now' && m4r.frames3 === 3, JSON.stringify(m4r));
  check('  Esc: home', m4r.esc === null);
  check('  one page of apps: no page dots', m4r.dotsHidden === true);
  const rep = Object.fromEntries(m4reports.filter(([k]) => k !== 'visible').map(([k, v]) => [k, v]));
  const vis = m4reports.filter(([k]) => k === 'visible').map(([, v]) => v);
  check('the library in the game: dial and message refuse (a real phone only), with the reason', rep.screen === 'game' && rep.dial?.ok === false && /on your phone/.test(rep.dial.e) && rep.message?.ok === false, JSON.stringify(rep));
  check('  open() of an app that is not installed is refused; of one that is, it opens', rep['open-nothing']?.ok === false && rep.open?.ok === true, JSON.stringify(rep));
  check("  the 'visible' event: false once another app took the screen", vis.includes(false), JSON.stringify(vis));

  // Esc and EDGEphone's page (the phone in V's hand, 2026-12-30): the phone in a frame of a file:
  // page, as in EDGEphone's window (the local phone may only be framed from file:). The page cannot
  // look inside, so it talks as EDGEphone's page does: Esc passed in on the home screen, and the phone
  // says Esc was pressed on its home screen.
  const escPage = join(OUT, 'esc-frame.html');
  writeFileSync(escPage, `<!doctype html><body style="margin:0"><iframe id="f" src="${base}/#s=${ls}" style="width:390px;height:844px;border:0"></iframe>`);
  const ESC = `(async () => { try {
    const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
    const f = document.getElementById('f');
    const got = [];
    addEventListener('message', (e) => { if (e.source === f.contentWindow && e.data?.edgemobile === 1) got.push(e.data.op); });
    // The framed phone can take a few seconds to start: Esc is passed in until it answers.
    for (let i = 0; i < 24 && !got.length; i++) { f.contentWindow.postMessage({ edgephone: 1, op: 'esc' }, '*'); await sleep(500); }
    return JSON.stringify({ got: [...new Set(got)] });
  } catch (e) { return JSON.stringify({ error: String(e) }); } })()`;
  const escOut = await new Promise((resolve) => {
    const proc = spawn(process.execPath, [join(HERE, 'shot.mjs'), pathToFileURL(escPage).href, join(shots, 'esc-in-frame.png'), '390', '845', ESC, '500'], { stdio: ['ignore', 'pipe', 'inherit'] });
    let text = '';
    proc.stdout.on('data', (d) => (text += d));
    proc.on('exit', () => resolve(text));
  });
  let escR = {};
  try { escR = JSON.parse(JSON.parse(escOut.match(/script: (.*)/)?.[1] ?? '""')); } catch {}
  check("in Chrome, the phone in a frame of a file: page (EDGEphone's window): Esc passed in on its home screen, and it tells the page Esc was pressed on its home screen", escR.got?.join() === 'esc-home', escOut.split('\n')[0]);

  // Pages: 17 more apps make 20 places with Settings, two pages; dots; past three open apps, the
  // one used longest ago closes.
  const dummies = [];
  for (let i = 1; i <= 17; i++) {
    const id = `dummy-${String(i).padStart(2, '0')}`;
    const dir = join(appsRoot, 'mobile-apps', id);
    mkdirSync(dir, { recursive: true });
    writeFileSync(join(dir, 'index.html'), '<!doctype html><title>d</title>');
    writeFileSync(join(dir, 'mobile-app.json'), JSON.stringify({ id, name: `Dummy ${i}`, entry: 'index.html' }));
    dummies.push(dir);
  }
  await waitMsg(l, (m) => m.t === 'apps' && m.apps.length >= 20, 5000);
  const PAGES = `(async () => { try {
    ${READY}
    for (let i = 0; i < 100 && !document.querySelector('[data-app="dummy-17"]'); i++) await sleep(100);
    const r = {};
    const pages = document.getElementById('apps');
    r.pages = pages.querySelectorAll('.page').length;
    r.firstPage = pages.querySelector('.page').querySelectorAll('.app').length;
    r.settingsLast = pages.lastElementChild.lastElementChild?.id;
    r.dots = document.getElementById('dots').hidden ? 0 : document.getElementById('dots').children.length;
    document.getElementById('dots').children[1].click(); await sleep(900);
    r.page = Math.round(pages.scrollLeft / pages.clientWidth);
    r.current = [...document.getElementById('dots').children].map((d) => d.getAttribute('aria-current')).join();
    const open = (id) => document.querySelector('[data-app="' + id + '"]').click();
    for (const id of ['dummy-01', 'dummy-02', 'dummy-03', 'dummy-04']) { open(id); await sleep(300); document.getElementById('homeBar').dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true })); window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' })); await sleep(100); }
    r.open = [...document.querySelectorAll('#appFrames iframe')].map((f) => f.dataset.app).sort().join();
    return JSON.stringify(r);
  } catch (e) { return JSON.stringify({ error: String(e) }); } })()`;
  m4out = await shoot('m4-pages.png', PAGES, '2500');
  try { m4r = JSON.parse(JSON.parse(m4out.match(/script: (.*)/)?.[1] ?? '""')); } catch { m4r = {}; }
  check('the home screen in pages: 20 places make two pages of up to 16, Settings last, two dots', m4r.pages === 2 && m4r.firstPage === 16 && m4r.settingsLast === 'openSettings' && m4r.dots === 2, JSON.stringify(m4r));
  check('  a dot goes to its page, and is marked', m4r.page === 1 && m4r.current === 'false,true', JSON.stringify(m4r));
  check('  past three open apps, the one used longest ago closes', m4r.open === 'dummy-02,dummy-03,dummy-04', m4r.open);
  for (const d of dummies) rmSync(d, { recursive: true, force: true });
  await waitMsg(l, (m) => m.t === 'apps' && m.apps.length === 3, 5000);
  // Night City Now open, for a look (tests/.out/shots/m4-night-city-now.png).
  m4out = await shoot('m4-night-city-now.png', `(async () => { ${READY} document.querySelector('[data-app="night-city-now"]').click(); await new Promise((r) => setTimeout(r, 3000)); return document.getElementById('appFrame')?.dataset.app ?? null; })()`, '2500');
  check('  Night City Now opens and draws (a screenshot to look at)', /night-city-now/.test(m4out), m4out.split('\n')[0]);
  // Its Share button only where sharing works. The frame cannot be read from here, so this reads
  // the app's files through the server; the screenshot shows the result.
  const ncnHtml = await new Promise((resolve) => http.get(`${base}/apps/night-city-now/index.html`, (res) => { let b = ''; res.on('data', (d) => (b += d)); res.on('end', () => resolve(b)); }));
  const ncnCss = await new Promise((resolve) => http.get(`${base}/apps/night-city-now/app.css`, (res) => { let b = ''; res.on('data', (d) => (b += d)); res.on('end', () => resolve(b)); }));
  check('  its Share button starts hidden, and its styles keep hidden meaning hidden', /id="share"[^>]*hidden/.test(ncnHtml) && /\[hidden\]\s*\{\s*display:\s*none\s*!important/.test(ncnCss));

  // EDGEphone's wiki (2026-12-31): the quickstarts' apps (Hello; Ping, with a package that is only
  // a service; Ping again with Night City's time, the third quickstart, in samples/ping-clock/ with
  // the same id) and the tutorial's Street Log, finished and at the end of each step 2 to 9. Each
  // manifest as apps.mjs reads it, each package through the bridge, the pages in Chrome. The
  // samples' packages get the stand-in REDnode by the id in their rednode-app.json (hooks.mjs).
  console.log("\nThe wiki's samples");
  const { Apps } = await import(pathToFileURL(join(PKG, 'server', 'apps.mjs')).href);
  const SAMPLES = join(REPO, 'samples');
  const STEPS = ['02', '03', '04', '05', '06', '07', '08', '09'];
  const sampleApps = [['hello', 'hello'], ['ping', 'ping'], ['ping-clock', 'ping'], ['street-log', 'street-log'], ...STEPS.map((n) => [`street-log-steps/step-${n}`, 'street-log'])];
  const ncTime = () => ({ time: `${String(Math.floor((H.time % 86400) / 3600)).padStart(2, '0')}:${String(Math.floor((H.time % 3600) / 60)).padStart(2, '0')}`, day: Math.floor(H.time / 86400) + 1 });
  const clearApps = () => { for (let i = l.got.length - 1; i >= 0; i--) if (l.got[i].t === 'apps') l.got.splice(i, 1); };
  // Each app alone in a folder, read as EDGEmobile reads mobile-apps/; its package's manifest names
  // the same id and files that are there. Steps 2 and 3 have no package yet.
  const manifestBad = [];
  for (const [dir, id] of sampleApps) {
    const root = join(OUT, 'sample-manifests', dir.replace('/', '-'));
    rmSync(root, { recursive: true, force: true });
    mkdirSync(root, { recursive: true });
    cpSync(join(SAMPLES, dir, 'mobile'), join(root, id), { recursive: true });
    const problems = [];
    const read = new Apps({ dir: root, log: (p) => problems.push(p) });
    read.close();
    const app = read.list[0];
    const pkgDir = join(SAMPLES, dir, 'rednode');
    let pkgOk = !app?.package;
    if (app?.package && existsSync(pkgDir)) {
      const m = JSON.parse(readFileSync(join(pkgDir, 'rednode-app.json'), 'utf8'));
      pkgOk = m.id === app.package && !!m.service && existsSync(join(pkgDir, m.service)) && (!m.main || existsSync(join(pkgDir, m.main)));
    } else if (app?.package) pkgOk = /step-0[23]$/.test(dir);
    if (!(read.list.length === 1 && app.id === id && app.icon === 'icon.svg' && !problems.length && pkgOk)) manifestBad.push(`${dir}: ${problems.join('; ') || JSON.stringify(app)}`);
  }
  check(`each sample's mobile-app.json is accepted by apps.mjs, with its icon, and its package's rednode-app.json names the same id and files that exist (${sampleApps.length} apps)`, manifestBad.length === 0, manifestBad.join(' | '));

  const install = (dir, id) => cpSync(join(SAMPLES, dir, 'mobile'), join(appsRoot, 'mobile-apps', id), { recursive: true });
  install('hello', 'hello');
  install('ping', 'ping');
  install('street-log', 'street-log');
  const pingSvc = await import(pathToFileURL(join(SAMPLES, 'ping', 'rednode', 'service.mjs')).href);
  H.services.ping = pingSvc;
  const slData = join(dataDir, '..', 'street-log');
  rmSync(slData, { recursive: true, force: true });
  const slSvc = await import(pathToFileURL(join(SAMPLES, 'street-log', 'rednode', 'service.mjs')).href);
  const slCalls = [];
  H.services['street-log'] = { mobile: (req) => (slCalls.push(req), slSvc.mobile(req)) };
  const aw = await waitMsg(l, (m) => m.t === 'apps' && ['hello', 'ping', 'street-log'].every((id) => m.apps.some((a) => a.id === id)), 5000);
  check('Hello, Ping and Street Log show on the phone, each with its icon', !!aw && ['hello', 'ping', 'street-log'].every((id) => aw.apps.find((a) => a.id === id).icon === `/apps/${id}/icon.svg`), JSON.stringify(aw?.apps.map((a) => a.id)));
  const helloCall = await callOf('hello', 'anything').then(() => null, (e) => e.message);
  check('  Hello has no package: a call from it says so', helloCall === 'Hello has no package on the PC.', helloCall);

  // Ping (the second quickstart): a package with a service file and no Node mod.
  const pong1 = await callOf('ping', 'ping', 'hello from the app');
  const pong2 = await callOf('ping', 'ping');
  check("Ping's call answers through the bridge: Pong number 1, for the game screen, with what the app said; then 2", pong1.reply === 'Pong number 1' && pong1.screen === 'game' && pong1.said === 'hello from the app' && pong2.reply === 'Pong number 2' && pong2.said === '', JSON.stringify([pong1, pong2]));
  let pingRefused = 0;
  for (const [caller, app] of [[{ id: 'some-mod' }, 'ping'], [{ id: 'edgemobile' }, 'hello']]) {
    H.callers.ping = caller;
    try { await pingSvc.mobile({ app, screen: 'game', call: 'ping', args: [] }); } catch { pingRefused++; }
  }
  H.callers.ping = null;
  const noSuch = await callOf('ping', 'nothing').then(() => null, (e) => e.message);
  check('  it answers EDGEmobile for its own app only, and names a call it does not have', pingRefused === 2 && noSuch === 'No such call: nothing', noSuch);
  delete H.services.ping;
  const pingOff = await callOf('ping', 'ping').then(() => null, (e) => e.message);
  check('  its package off: the call fails, and the app gets the reason', pingOff === 'Ping needs its REDnode package switched on in the Mod Manager.', pingOff);

  // Ping with Night City's time (the third quickstart): the same app id, now with a Node mod.
  rmSync(join(appsRoot, 'mobile-apps', 'ping'), { recursive: true, force: true });
  install('ping-clock', 'ping');
  if (!H.world) H.setWorld(true);
  const clockSvc = await import(pathToFileURL(join(SAMPLES, 'ping-clock', 'rednode', 'service.mjs')).href);
  const pingCalls = [];
  H.services.ping = { mobile: (req) => (pingCalls.push(req), clockSvc.mobile(req)) };
  const clk = await callOf('ping', 'clock');
  check("Ping with Night City's time: 'clock' answers the game's time and day", clk.inWorld === true && clk.time === ncTime().time && clk.day === ncTime().day, JSON.stringify(clk));
  const pong3 = await callOf('ping', 'ping', 'again');
  check('  and it still pings (a new start counts from 1)', pong3.reply === 'Pong number 1' && pong3.said === 'again', JSON.stringify(pong3));
  drain();
  l.send({ t: 'app-open', app: 'ping' });
  const clkEv = await waitMsg(l, (m) => m.t === 'app-event' && m.app === 'ping' && m.event === 'clock', 8000);
  check("  its news every 5 seconds reaches the app open on the phone ('clock')", clkEv?.data?.inWorld === true && clkEv.data.time === ncTime().time, JSON.stringify(clkEv?.data));
  l.send({ t: 'app-close', app: 'ping' });

  // Street Log, the tutorial's finished app, open on the phone in the game.
  drain();
  l.send({ t: 'app-open', app: 'street-log' });
  let sl = await callOf('street-log', 'list');
  check('Street Log (the tutorial\'s finished app): no notes at first', Array.isArray(sl) && sl.length === 0, JSON.stringify(sl));
  sl = await callOf('street-log', 'add', "  Met a fixer at Lizzie's. Owes me one.  ");
  const kept = existsSync(join(slData, 'notes.json')) ? JSON.parse(readFileSync(join(slData, 'notes.json'), 'utf8')) : [];
  check("  a note from the game: trimmed, with Night City's time and day, kept in notes.json in the package's data folder", sl.length === 1 && sl[0].text === "Met a fixer at Lizzie's. Owes me one." && sl[0].from === 'game' && sl[0].when?.time === ncTime().time && sl[0].when?.day === ncTime().day && kept[0]?.text === sl[0].text, JSON.stringify(sl));
  const notesEv = await waitMsg(l, (m) => m.t === 'app-event' && m.app === 'street-log' && m.event === 'notes', 3000);
  check("  and the package tells the screens with the app open ('notes')", notesEv?.data?.length === 1 && notesEv.data[0].text === sl[0].text, JSON.stringify(notesEv?.data));
  const emptyNote = await callOf('street-log', 'add', '   ').then(() => null, (e) => e.message);
  const notText = await callOf('street-log', 'add', 42).then(() => null, (e) => e.message);
  sl = await callOf('street-log', 'add', 'x'.repeat(300));
  check('  an empty note, or one that is not text, is refused ("Write something first."); a long one is cut to 280', emptyNote === 'Write something first.' && notText === 'Write something first.' && sl.length === 2 && sl[0].text.length === 280, `${emptyNote} / ${notText} / ${sl[0]?.text.length}`);
  // A refusal the package threw keeps EDGEmobile's connection to it: one listener for its news, so
  // each event reaches the phone once (the bridge dropped and remade it, adding a listener each time).
  check("  the package's own refusals keep EDGEmobile's one connection: a single listener for its news", H.events.get('street-log mobile')?.size === 1, String(H.events.get('street-log mobile')?.size));
  drain();
  clearApps();
  // A note from a real phone: the call EDGEmobile's bridge makes for one (screen 'phone').
  H.callers['street-log'] = { id: 'edgemobile' };
  await slSvc.mobile({ app: 'street-log', screen: 'phone', call: 'add', args: ['From the street, on my phone.'] });
  H.callers['street-log'] = null;
  const phoneEv = await waitMsg(l, (m) => m.t === 'app-event' && m.app === 'street-log' && m.event === 'notes', 3000);
  check('  a note written on a real phone reaches the game at once, marked from the phone, newest first', phoneEv?.data?.[0]?.from === 'phone' && phoneEv.data[0].text === 'From the street, on my phone.' && phoneEv.data.length === 3, JSON.stringify(phoneEv?.data?.[0]));
  const badge1 = await waitMsg(l, (m) => m.t === 'apps' && m.apps.find((a) => a.id === 'street-log')?.badge === 1, 3000);
  check("  and puts a 1 on Street Log's icon", !!badge1);
  await callOf('street-log', 'looked');
  const badge0 = await waitMsg(l, (m) => m.t === 'apps' && m.apps.find((a) => a.id === 'street-log')?.badge === 0, 3000);
  check('  opened in the game (looked): the badge goes', !!badge0);
  const restarted = await import(`${pathToFileURL(join(SAMPLES, 'street-log', 'rednode', 'mod.mjs')).href}?restart`);
  check('  the notes stay when the package starts again (read from notes.json)', restarted.list().length === 3 && restarted.list()[0].from === 'phone', JSON.stringify(restarted.list().map((x) => x.from)));
  // A load starting between two calls, then the main menu: no time, and no failure.
  H.eventLate = 200;
  H.loadAt = 'GetTimeSystem';
  sl = await callOf('street-log', 'add', 'During a load.');
  const duringLoad = sl[0].when;
  await wait(400);
  H.setWorld(false, true);
  await wait(100);
  const clkOff = await callOf('ping', 'clock');
  sl = await callOf('street-log', 'add', 'At the main menu.');
  check("a load starting, then the main menu: Street Log's notes have no time (the page says 'before a save was loaded'), Ping's clock says V is not in the world", duringLoad === null && sl[0].when === null && sl[0].text === 'At the main menu.' && clkOff.inWorld === false, JSON.stringify({ duringLoad, menu: sl[0], clkOff }));
  delete H.eventLate;
  H.loadAt = null;
  H.setWorld(true);
  await wait(300);

  // The pages in Chrome. In the shell, as a player opens them (real clicks reach into the frame);
  // and each page on its own, with this script playing the shell's side of /mobile.js (the page
  // is its own parent there), so the page itself can be read.
  const pageRun = (appId, out, script, w = '390', hgt = '845') => new Promise((resolve) => {
    const proc = spawn(process.execPath, [join(HERE, 'shot.mjs'), `${base}/apps/${appId}/index.html`, join(shots, out), w, hgt, script, '1500'], { stdio: ['ignore', 'pipe', 'inherit'] });
    let text = '';
    proc.stdout.on('data', (d) => (text += d));
    proc.on('exit', () => {
      let r = {};
      try { r = JSON.parse(JSON.parse(text.match(/script: (.*)/)?.[1] ?? '""')); } catch {}
      resolve(r);
    });
  });
  const shellRun = async (out, script) => {
    const text = await shoot(out, script, '2500');
    try { return JSON.parse(JSON.parse(text.match(/script: (.*)/)?.[1] ?? '""')); } catch { return {}; }
  };
  // The shell's side: answers each call from `answers` (a string starting with ! is an error),
  // keeps the calls in __calls and every op the page posted in __posts, and says init.
  const fakeShell = (screen, answers) => `
    const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
    const $ = (id) => document.getElementById(id);
    window.__calls = []; window.__posts = [];
    const answers = ${JSON.stringify(answers)};
    const toPage = (m) => postMessage({ mobile: 1, ...m }, '*');
    addEventListener('message', (e) => {
      const m = e.data;
      if (!m || m.mobile !== 1 || ['init', 'theme', 'result', 'event'].includes(m.op)) return;
      __posts.push(m.op);
      if (m.op !== 'call') return;
      __calls.push({ call: m.call, args: m.args });
      const a = answers[m.call];
      const reply = typeof a === 'string' && a.startsWith('!') ? { ok: false, error: a.slice(1) } : { ok: true, value: a ?? true };
      setTimeout(() => toPage({ op: 'result', id: m.id, ...reply }), 0);
    });
    toPage({ op: 'init', screen: '${screen}', share: false, theme: 'nightcity' });
    await sleep(300);`;
  const openIn = (id) => `(async () => { try {
    ${READY}
    for (let i = 0; i < 100 && !document.querySelector('[data-app="${id}"]'); i++) await sleep(100);
    document.querySelector('[data-app="${id}"]').click(); await sleep(2500);
    const f = document.getElementById('appFrame'); const b = f.getBoundingClientRect();
    return JSON.stringify({ app: f.dataset.app, x: b.x, y: b.y, w: b.width, h: b.height });
  } catch (e) { return JSON.stringify({ error: String(e) }); } })()`;

  // Hello.
  const frame = await shellRun('samples-hello.png', openIn('hello'));
  check('in Chrome: Hello opens on the phone (a screenshot to look at)', frame.app === 'hello' && frame.w > 300, JSON.stringify(frame));
  const fw = String(Math.round(frame.w || 390));
  const fh = String(Math.round(frame.h || 845));
  let pr = await pageRun('hello', 'samples-hello-page.png', `(async () => { try { ${fakeShell('game', {})}
    const r = { where: $('where').textContent };
    $('home').click(); await sleep(50); r.posts = __posts.join();
    return JSON.stringify(r);
  } catch (e) { return JSON.stringify({ error: String(e) }); } })()`, fw, fh);
  check('  its page says it is on the phone in the game, and Home goes home', pr.where === 'You are on the phone in the game.' && pr.posts === 'home', JSON.stringify(pr));

  // Ping with Night City's time.
  pr = await pageRun('ping', 'samples-ping-page.png', `(async () => { try { ${fakeShell('game', { clock: { inWorld: true, time: '14:05', day: 4 }, ping: { reply: 'Pong number 1', screen: 'game', said: 'hello from the app' } })}
    const r = { clock: $('clock').textContent, atOpen: __calls.map((c) => c.call).join() };
    $('ping').click(); await sleep(200);
    r.out = $('out').textContent; r.pingArgs = JSON.stringify(__calls.find((c) => c.call === 'ping')?.args);
    toPage({ op: 'event', event: 'clock', data: { inWorld: true, time: '14:10', day: 4 } }); await sleep(100); r.news = $('clock').textContent;
    toPage({ op: 'event', event: 'clock', data: { inWorld: false } }); await sleep(100); r.menu = $('clock').textContent;
    answers.ping = '!Ping needs its REDnode package switched on in the Mod Manager.';
    $('ping').click(); await sleep(200); r.error = $('out').textContent;
    const b = $('ping').getBoundingClientRect(); r.pingAt = [b.x + b.width / 2, b.y + b.height / 2];
    return JSON.stringify(r);
  } catch (e) { return JSON.stringify({ error: String(e) }); } })()`, fw, fh);
  check("Ping's page: the clock asked once at the start and shown; Ping the PC shows the answer; the clock's news moves it on, and says Load a save at the main menu; an error shows", pr.atOpen === 'clock' && pr.clock === '14:05, day 4' && pr.out === 'Pong number 1, on the game screen' && pr.pingArgs === '["hello from the app"]' && pr.news === '14:10, day 4' && pr.menu === 'Load a save' && pr.error === 'Ping needs its REDnode package switched on in the Mod Manager.', JSON.stringify(pr));
  pingCalls.length = 0;
  if (pr.pingAt) process.env.SHOT_STEPS = JSON.stringify([{ click: [frame.x + pr.pingAt[0], frame.y + pr.pingAt[1]], wait: 1500, shot: 'samples-ping-clock.png' }]);
  const pingShell = await shellRun('samples-ping-open.png', openIn('ping'));
  delete process.env.SHOT_STEPS;
  check('  in the shell: Ping opens, asks the clock, and a click on Ping the PC reaches its package from the game screen', pingShell.app === 'ping' && pingCalls.some((c) => c.call === 'clock') && pingCalls.some((c) => c.call === 'ping' && c.screen === 'game' && c.args[0] === 'hello from the app'), pingCalls.map((c) => c.call).join());

  // Street Log's page.
  const D = '\\u00b7';
  pr = await pageRun('street-log', 'samples-street-log-page.png', `(async () => { try { ${fakeShell('game', { list: [{ text: '<b>bold?</b>', when: null, from: 'game' }, { text: 'Hi', when: { time: '14:05', day: 4 }, from: 'phone' }] })}
    const r = {};
    const heads = () => [...document.querySelectorAll('#notes .when')].map((e) => e.textContent);
    const shown = (id) => getComputedStyle($(id)).display !== 'none';
    r.screen = $('screen').textContent;
    r.atOpen = __calls.map((c) => c.call).join();
    r.heads = heads().join() === ['before a save was loaded ${D} from the game', '14:05 ${D} day 4 ${D} from your phone'].join();
    r.asText = document.querySelector('#notes .text').textContent === '<b>bold?</b>' && !document.querySelector('#notes b');
    r.emptyHidden = !shown('empty');
    toPage({ op: 'event', event: 'notes', data: [] }); await sleep(100);
    r.news = document.querySelectorAll('#notes li').length === 0 && shown('empty');
    __calls.length = 0; toPage({ op: 'event', event: 'visible', data: true }); await sleep(200);
    r.visible = __calls.map((c) => c.call).join();
    answers.add = [{ text: 'Met a fixer', when: { time: '14:05', day: 4 }, from: 'game' }];
    __calls.length = 0; $('text').value = '  Met a fixer  '; $('add').click(); await sleep(200);
    r.add = JSON.stringify(__calls[0]); r.cleared = $('text').value === ''; r.drawn = heads().join();
    __calls.length = 0; $('text').value = 'line';
    $('text').dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', shiftKey: true, bubbles: true, cancelable: true })); await sleep(100);
    r.shiftEnter = __calls.length;
    $('text').dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true })); await sleep(200);
    r.enter = __calls.map((c) => c.call).join();
    __calls.length = 0; $('text').value = '   '; $('add').click(); await sleep(100); r.blank = __calls.length;
    answers.add = '!Street Log needs its REDnode package switched on in the Mod Manager.';
    $('text').value = 'x'; $('add').click(); await sleep(200);
    r.error = $('note').textContent; r.keptText = $('text').value; r.enabled = !$('add').disabled;
    __posts.length = 0; window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' })); await sleep(50); r.esc = __posts.join();
    const red = () => getComputedStyle($('add')).backgroundColor;
    const before = red(); toPage({ op: 'theme', theme: 'edgemodders' }); await sleep(100);
    r.theme = document.documentElement.dataset.theme; r.turns = red() !== before;
    toPage({ op: 'theme', theme: 'nightcity' }); await sleep(100);
    const t = $('text').getBoundingClientRect(); const a = $('add').getBoundingClientRect();
    r.textAt = [t.x + t.width / 2, t.y + t.height / 2]; r.addAt = [a.x + a.width / 2, a.y + a.height / 2];
    return JSON.stringify(r);
  } catch (e) { return JSON.stringify({ error: String(e) }); } })()`, fw, fh);
  check("Street Log's page in the game: 'in the game', the list asked and the badge cleared (looked) at the start, each note's time or 'before a save was loaded' and its screen, a note's text shown as text", pr.screen === 'in the game' && pr.atOpen === 'list,looked' && pr.heads === true && pr.asText === true && pr.emptyHidden === true, JSON.stringify(pr));
  check("  the package's news redraws the list ('No notes yet.' when empty); shown again, it reads the list afresh", pr.news === true && pr.visible === 'list,looked', JSON.stringify(pr));
  check('  Add to the log sends the note trimmed, draws the answer and empties the box; Enter adds, Shift+Enter does not; a blank note sends nothing', pr.add === '{"call":"add","args":["Met a fixer"]}' && pr.cleared === true && /from the game/.test(pr.drawn) && pr.shiftEnter === 0 && pr.enter === 'add' && pr.blank === 0, JSON.stringify(pr));
  check('  an error shows under the panel, keeping the text, the button usable again; Esc goes home; the Edgemodders theme turns the button', pr.error === 'Street Log needs its REDnode package switched on in the Mod Manager.' && pr.keptText === 'x' && pr.enabled === true && pr.esc === 'key' && pr.theme === 'edgemodders' && pr.turns === true, JSON.stringify(pr));
  // In the shell: a note typed and added with real clicks.
  slCalls.length = 0;
  if (pr.textAt && pr.addAt) {
    // The first click into the page gives it focus, the second the text box (one was not enough).
    process.env.SHOT_STEPS = JSON.stringify([
      { click: [frame.x + pr.textAt[0], frame.y + pr.textAt[1]], wait: 300 },
      { click: [frame.x + pr.textAt[0], frame.y + pr.textAt[1]], type: 'Choomba at the noodle stand says hi.', wait: 600 },
      { click: [frame.x + pr.addAt[0], frame.y + pr.addAt[1]], wait: 1500, shot: 'samples-street-log-note.png' },
    ]);
  }
  const slShell = await shellRun('samples-street-log.png', openIn('street-log'));
  delete process.env.SHOT_STEPS;
  const typed = slCalls.find((c) => c.call === 'add');
  check('in Chrome: Street Log opens in the shell, reads its notes, clears its badge, and a note typed and added with real clicks reaches its package from the game screen (screenshots to look at)', slShell.app === 'street-log' && slCalls[0]?.call === 'list' && slCalls.some((c) => c.call === 'looked') && typed?.screen === 'game' && typed.args[0] === 'Choomba at the noodle stand says hi.' && JSON.parse(readFileSync(join(slData, 'notes.json'), 'utf8'))[0].text === typed.args[0], slCalls.map((c) => `${c.call}:${c.screen}`).join());

  // Each step of the tutorial: its manifest (above), and from step 4 its own package loaded and
  // answering as that step says, through the bridge, with an empty data folder each time.
  const stepBad = [];
  for (const n of STEPS) {
    const dir = join(SAMPLES, 'street-log-steps', `step-${n}`);
    const at = Number(n);
    if (!existsSync(join(dir, 'rednode'))) {
      if (at >= 4) stepBad.push(`step ${n}: no package`);
      continue;
    }
    rmSync(slData, { recursive: true, force: true });
    const svc = await import(pathToFileURL(join(dir, 'rednode', 'service.mjs')).href);
    H.services['street-log'] = svc;
    drain();
    clearApps();
    const first = await callOf('street-log', 'list');
    const added = await callOf('street-log', 'add', `Step ${n}`);
    const news = await waitMsg(l, (m) => m.t === 'app-event' && m.app === 'street-log' && m.event === 'notes', at >= 7 ? 3000 : 600);
    const looked = await callOf('street-log', 'looked').then(() => 'ok', (e) => e.message);
    let badge = null;
    if (at >= 8) {
      clearApps();
      H.callers['street-log'] = { id: 'edgemobile' };
      await svc.mobile({ app: 'street-log', screen: 'phone', call: 'add', args: ['From the phone'] });
      H.callers['street-log'] = null;
      badge = !!(await waitMsg(l, (m) => m.t === 'apps' && m.apps.find((a) => a.id === 'street-log')?.badge === 1, 3000));
    }
    const timed = added[0]?.when?.time === ncTime().time && added[0]?.when?.day === ncTime().day;
    const want = { first: first.length === 0, added: added.length === 1 && added[0].text === `Step ${n}` && added[0].from === 'game', timed: at >= 6 ? timed : added[0]?.when === null, news: at >= 7 ? !!news : !news, looked: at >= 8 ? looked === 'ok' : looked === 'No such call: looked', badge: at >= 8 ? badge : true };
    const wrong = Object.entries(want).filter(([, ok]) => !ok).map(([k]) => k);
    if (wrong.length) stepBad.push(`step ${n}: ${wrong.join(',')}`);
  }
  check("each of the tutorial's steps loads: steps 2 and 3 the app alone; from step 4 the package keeps notes, from 6 with Night City's time, from 7 with news, from 8 with the badge and looked", stepBad.length === 0, stepBad.join(' | '));

  console.log(`\n${results.filter(Boolean).length}/${results.length} passed.`);
  process.exit(results.every(Boolean) ? 0 : 1);
}

// For a real browser: a tunnel, QR links written to .out/data/edgemobile/browser.json, and Allow pressed as a
// player would (after the code shows). Runs until `minutes` pass, then stops the tunnel.
if (mode === 'browser') {
  const minutes = Number(process.argv[3] ?? 8);
  const out = join(dataDir, 'browser.json');
  H.toMod({ type: 'hello' });
  if (!['starting', 'ready'].includes(state?.tunnel.status)) H.toMod({ type: 'start' });
  await until((s) => s.type === 'state' && s.tunnel.status === 'ready', 90000, 'the tunnel');
  const write = (extra = {}) => writeFileSync(out, JSON.stringify({ url: state.tunnel.url, link: state.qr?.link ?? null, phones: state.phones, pending: state.pending, ...extra }, null, 2));
  H.toMod({ type: 'new-key' });
  await until((m) => m.type === 'state' && !!m.qr, 5000);
  write();
  console.log(`READY ${state.qr.link}`);
  const localUrl = await new Promise((resolve) => { H.fromMod = ((orig) => (m) => { orig(m); if (m.type === 'local') resolve(m.url); })(H.fromMod); H.toMod({ type: 'local' }); });
  console.log(`LOCAL ${localUrl}`);
  let allowed = 0;
  let seenCode = null;
  H.fromMod = ((orig) => (m) => {
    orig(m);
    if (m.type !== 'state') return;
    if (m.pending && m.pending.code !== seenCode) {
      seenCode = m.pending.code;
      console.log(`PENDING ${m.pending.code} ${m.pending.name}`);
      setTimeout(() => { allowed++; H.toMod({ type: 'allow' }); }, 1500);
    }
    if (!m.qr && !m.pending) H.toMod({ type: 'new-key' });
    write({ allowed });
  })(H.fromMod);
  setTimeout(() => { H.toMod({ type: 'stop' }); setTimeout(() => process.exit(0), 2000); }, minutes * 60000);
}
