// The loader as an installed app (M5): its files, then the real loader (docs/phone/) served from
// 127.0.0.1 in headless Chrome over the DevTools protocol. Chrome's own installability check, the
// service worker, the offer to install and Not now, the iPhone hint, the Scan the code shortcut with
// a stand-in camera, and the app opening with the network gone. No tunnel, no game.
//   node tests/loader.mjs        (node tests/all.mjs runs it as the mode `loader`)
// Screenshots of each screen go in tests/.out/loader/.
import { spawn } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { dirname, extname, join, normalize } from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url));
// LOADER_DIR checks another copy of the loader (an older one, to see the checks fail).
const PHONE = process.env.LOADER_DIR ?? join(HERE, '..', 'docs', 'phone');
const OUT = join(HERE, '.out', 'loader');
mkdirSync(OUT, { recursive: true });
const WebSocket = createRequire(join(HERE, '..', 'edgemobile', 'package.json'))('ws');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const results = [];
function check(name, ok, detail = '') {
  results.push(!!ok);
  console.log(`${ok ? 'PASS' : 'FAIL'} ${name}${ok || !detail ? '' : `: ${detail}`}`);
}

// --- The files -----------------------------------------------------------------------------------

const pngSize = (file) => {
  const b = readFileSync(file);
  return b.toString('latin1', 1, 4) === 'PNG' ? [b.readUInt32BE(16), b.readUInt32BE(20)] : null;
};
const manifest = JSON.parse(readFileSync(join(PHONE, 'manifest.webmanifest'), 'utf8'));
const iconsOk = manifest.icons.every((i) => {
  const f = join(PHONE, i.src);
  const s = existsSync(f) && pngSize(f);
  return s && `${s[0]}x${s[1]}` === i.sizes;
});
check('the manifest: every icon is there at the size it says', iconsOk, JSON.stringify(manifest.icons));
check('the manifest: an adaptive (maskable) icon of 512 pixels for Android', manifest.icons.some((i) => i.purpose === 'maskable' && i.sizes === '512x512'));
const shortcut = manifest.shortcuts?.find((s) => s.name === 'Scan the code');
check('the manifest: a "Scan the code" shortcut inside the app\'s scope', shortcut?.url === './?scan' && manifest.scope === './');
const sw = readFileSync(join(PHONE, 'sw.js'), 'utf8');
const files = JSON.parse(sw.match(/const FILES = (\[[^\]]*\])/)[1].replace(/'/g, '"'));
check('the service worker keeps every file the app needs offline, and each is there', files.every((f) => f === './' || existsSync(join(PHONE, f))) && ['loader.js', 'index.html', 'icon-maskable-512.png', 'apple-touch-icon.png'].every((f) => files.includes(f)), JSON.stringify(files));
const html = readFileSync(join(PHONE, 'index.html'), 'utf8');
const apple = join(PHONE, 'apple-touch-icon.png');
check('an iPhone icon of 180 pixels, named by the page', html.includes('href="apple-touch-icon.png"') && existsSync(apple) && pngSize(apple)?.join('x') === '180x180');

// --- The loader in Chrome ------------------------------------------------------------------------

const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.png': 'image/png', '.webmanifest': 'application/manifest+json' };
const server = createServer((req, res) => {
  const path = decodeURIComponent(new URL(req.url, 'http://x').pathname);
  const file = normalize(join(PHONE, path === '/' ? 'index.html' : path));
  if (!file.startsWith(PHONE) || !existsSync(file)) {
    res.writeHead(404).end();
    return;
  }
  res.writeHead(200, { 'content-type': TYPES[extname(file)] ?? 'application/octet-stream', 'cache-control': 'no-cache' });
  res.end(readFileSync(file));
});
await new Promise((r) => server.listen(0, '127.0.0.1', r));
const BASE = `http://127.0.0.1:${server.address().port}`;

const chrome = ['C:/Program Files/Google/Chrome/Application/chrome.exe', `${process.env.LOCALAPPDATA}/Google/Chrome/Application/chrome.exe`].find(existsSync);
if (!chrome) {
  console.log('Chrome not found: the checks in Chrome cannot run.');
  check('Chrome is installed', false);
}
const port = 9800 + Math.floor(Math.random() * 150);
const proc = spawn(chrome, ['--headless=new', `--remote-debugging-port=${port}`, `--user-data-dir=${mkdtempSync(join(tmpdir(), 'em-loader-'))}`, '--window-size=412,915', '--hide-scrollbars', 'about:blank'], { stdio: 'ignore' });
let target;
for (let i = 0; i < 50 && !target; i++) {
  await sleep(200);
  try {
    target = (await (await fetch(`http://127.0.0.1:${port}/json`)).json()).find((t) => t.type === 'page');
  } catch {}
}
const ws = new WebSocket(target.webSocketDebuggerUrl);
await new Promise((r) => ws.once('open', r));
let id = 0;
const call = (method, params = {}) => new Promise((resolve) => {
  const n = ++id;
  const on = (d) => {
    const m = JSON.parse(d);
    if (m.id === n) {
      ws.off('message', on);
      resolve(m.result ?? { error: m.error });
    }
  };
  ws.on('message', on);
  ws.send(JSON.stringify({ id: n, method, params }));
});
const js = async (expression) => (await call('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true }))?.result?.value;
async function until(expression, ms = 8000) {
  for (const t0 = Date.now(); Date.now() - t0 < ms; await sleep(150)) if (await js(expression)) return true;
  return false;
}
const shown = (sel) => `(() => { const e = document.querySelector('${sel}'); return !!e && !e.hidden && getComputedStyle(e).display !== 'none'; })()`;
async function go(url) {
  await call('Page.navigate', { url });
  await until('document.readyState === "complete"');
  await sleep(400);
}
async function shot(name) {
  const s = await call('Page.captureScreenshot', { format: 'png' });
  writeFileSync(join(OUT, name), Buffer.from(s.data, 'base64'));
}
const fakeInstallOffer = 'window.dispatchEvent(Object.assign(new Event("beforeinstallprompt", { cancelable: true }), { prompt: async () => {} })), true';

try {
  await call('Page.enable');
  await call('Emulation.setDeviceMetricsOverride', { width: 412, height: 915, deviceScaleFactor: 1, mobile: true });

  // A first visit with no game known: Connect to your game.
  await go(`${BASE}/`);
  check('a first visit asks to scan the game\'s code; no frame shows', (await js(shown('#scan'))) && !(await js(shown('#frame'))));
  await shot('1-first-visit.png');

  // Chrome's own view of the app.
  check('the service worker starts', await until('navigator.serviceWorker.ready.then((r) => !!r.active)', 10000));
  await go(`${BASE}/`);
  check('after a reload, the service worker serves the page', await until('!!navigator.serviceWorker.controller', 5000));
  const man = await call('Page.getAppManifest');
  check('Chrome reads the manifest with no errors', man.url?.endsWith('manifest.webmanifest') && (man.errors ?? []).length === 0, JSON.stringify(man.errors ?? man));
  let inst = null;
  for (let i = 0; i < 10; i++) {
    inst = await call('Page.getInstallabilityErrors');
    if (inst.installabilityErrors?.length === 0) break;
    await sleep(500);
  }
  check('Chrome finds the app installable (no installability errors)', inst.installabilityErrors?.length === 0, JSON.stringify(inst));

  // The offer to install, at the top, clear of Connect to your game; Not now is kept.
  await js(fakeInstallOffer);
  const offered = await until(shown('#install'), 2000);
  const clear = await js(`(() => { const a = document.querySelector('#install').getBoundingClientRect(), b = document.querySelector('#scan').getBoundingClientRect(); return a.bottom <= b.top; })()`);
  check('Android\'s offer to install shows, above the other panel, not over it', offered && clear);
  await shot('2-install-offer.png');
  await js('document.querySelector("#installNo").click(), true');
  check('Not now closes it and is remembered', !(await js(shown('#install'))) && Number(await js('localStorage.getItem("edgemobile.installNotNow")')) > 0);
  await go(`${BASE}/`);
  await js(fakeInstallOffer);
  await sleep(500);
  check('after Not now, the offer does not show again on the next visit', !(await js(shown('#install'))));

  // An iPhone in Safari: how to install, since it has no install button for pages.
  await js('localStorage.removeItem("edgemobile.installNotNow"), true');
  await call('Emulation.setUserAgentOverride', { userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Mobile/15E148 Safari/604.1', platform: 'iPhone' });
  await go(`${BASE}/`);
  const hint = await js('document.querySelector("#installText").textContent');
  check('on an iPhone, the page says how to install (Share, then Add to Home Screen), with no Install button', (await js(shown('#install'))) && /Share.*Add to Home Screen/.test(hint) && !(await js(shown('#installYes'))), hint);
  await shot('3-iphone-hint.png');
  await js('document.querySelector("#installNo").click(), true');
  await go(`${BASE}/`);
  check('after OK, the iPhone hint does not show again on the next visit', !(await js(shown('#install'))));
  await call('Emulation.setUserAgentOverride', { userAgent: '' });

  // The Scan the code shortcut, with a stand-in camera and barcode reader that see a game's code.
  const fake = await call('Page.addScriptToEvaluateOnNewDocument', {
    source: `window.BarcodeDetector = class { static async getSupportedFormats() { return ['qr_code']; } async detect() { return [{ rawValue: location.origin + '/#h=shortcut-test.trycloudflare.com&k=onetimekey' }]; } };
      navigator.mediaDevices.getUserMedia = async () => { const c = document.createElement('canvas'); c.width = c.height = 8; c.getContext('2d').fillRect(0, 0, 8, 8); return c.captureStream(); };`,
  });
  await go(`${BASE}/?scan`);
  const scanned = await until('localStorage.getItem("edgemobile.host") === "shortcut-test.trycloudflare.com"', 5000);
  const frameSrc = await js('document.querySelector("#frame").src');
  check('the shortcut opens the camera at once and a scanned code connects to that game, with its one-time key', scanned && frameSrc === 'https://shortcut-test.trycloudflare.com/#k=onetimekey', frameSrc);
  check('the shortcut leaves no ?scan in the address', (await js('location.search')) === '');
  await call('Page.removeScriptToEvaluateOnNewDocument', { identifier: fake.identifier });

  // No network: the installed app still opens, from the service worker, on Can't reach your game.
  // A game it knows from before, so it tries that one.
  await js('localStorage.setItem("edgemobile.host", "gone-test.trycloudflare.com"), true');
  await new Promise((r) => server.close(r));
  server.closeAllConnections?.();
  await go(`${BASE}/`);
  check('with the network gone, the app opens from its own copy and says it can\'t reach the game', await until(shown('#offline'), 12000), await js('document.body.innerText.slice(0, 200)'));
  await shot('4-offline.png');
} finally {
  ws.close();
  proc.kill();
  server.close();
}

console.log(`\n${results.filter(Boolean).length}/${results.length} passed.`);
process.exit(results.every(Boolean) ? 0 : 1);
