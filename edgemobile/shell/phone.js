// EDGEmobile's phone OS, served by the player's PC (docs/design.md, "The OS" and "M3 plan"):
// pairing, the home screen and Settings. The same page runs on the real phone (through the
// tunnel, inside the loader) and in the game's phone window (from 127.0.0.1).
//
// The phone proves itself by signing the PC's challenge for each connection. Inside the loader,
// the loader signs, with a key it keeps on its own origin and will not give out. Opened
// directly, this page keeps a key of its own, which lasts only as long as this tunnel address.
// The in-game window instead brings a local session (#s=), good through 127.0.0.1 only.

const $ = (id) => document.getElementById(id);
const LOADER_ORIGIN = 'https://mobile.edgemodders.ai';
const THEMES = ['nightcity', 'edgemodders'];
const framed = window.parent !== window;
let apps = []; // the installed mobile apps, as the PC lists them
const open = new Map(); // the apps kept open (up to MAX_OPEN): id -> { app, frame, used }
let shown = null; // the id of the app shown full screen, or null at home
const MAX_OPEN = 3;

// The key or session arrives after the #, which never leaves the phone. Take it out of the
// address bar at once.
const hash = new URLSearchParams(location.hash.slice(1));
let key = hash.get('k');
const session = hash.get('s');
if (location.hash) history.replaceState(null, '', location.pathname);
const inGame = !!session; // the game's own phone window: no dock
document.body.classList.toggle('in-game', inGame);

// The last theme seen, until the PC says which: no flash of the wrong colours.
try {
  applyTheme(localStorage.getItem('edgemobile.theme'));
} catch {
  // storage blocked
}

// Tell the loader the page is up, so it shows the frame.
if (framed && !inGame) window.parent.postMessage({ edgemobile: 'ready' }, LOADER_ORIGIN);

const b64url = (buf) => btoa(String.fromCharCode(...new Uint8Array(buf))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const signedText = (origin, challenge) => new TextEncoder().encode(`edgemobile-auth\n${origin}\n${challenge}`);

// Asking the loader, which answers only its own frame.
const asks = new Map();
let nextAsk = 1;
window.addEventListener('message', (e) => {
  if (e.source !== window.parent || e.origin !== LOADER_ORIGIN) return;
  const done = asks.get(e.data?.id);
  if (!done) return;
  asks.delete(e.data.id);
  done(e.data);
});
function askLoader(msg, ms = 3000) {
  return new Promise((resolve, reject) => {
    const id = nextAsk++;
    const timer = setTimeout(() => {
      asks.delete(id);
      reject(new Error('the loader did not answer'));
    }, ms);
    asks.set(id, (m) => {
      clearTimeout(timer);
      if (m.error) reject(new Error(m.error));
      else resolve(m);
    });
    window.parent.postMessage({ ...msg, id }, LOADER_ORIGIN);
  });
}

const loaderSigner = {
  pub: async () => (await askLoader({ edgemobile: 'pub' })).pub,
  sign: async (challenge) => (await askLoader({ edgemobile: 'sign', challenge })).sig,
};

// This page's own key, for a browser without the loader. Non-extractable, kept in IndexedDB.
const ownSigner = {
  pair: null,
  async keys() {
    this.pair ??= await keptKeys();
    return this.pair;
  },
  async pub() {
    const { kty, crv, x, y } = await crypto.subtle.exportKey('jwk', (await this.keys()).publicKey);
    return { kty, crv, x, y };
  },
  async sign(challenge) {
    const sig = await crypto.subtle.sign({ name: 'ECDSA', hash: 'SHA-256' }, (await this.keys()).privateKey, signedText(location.origin, challenge));
    return b64url(sig);
  },
};

async function keptKeys() {
  const make = () => crypto.subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, false, ['sign', 'verify']);
  let db;
  try {
    db = await new Promise((resolve, reject) => {
      const req = indexedDB.open('edgemobile', 1);
      req.onupgradeneeded = () => req.result.createObjectStore('keys');
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
  } catch {
    return make(); // storage blocked: the key lasts as long as the page
  }
  const get = () => new Promise((resolve) => {
    const req = db.transaction('keys').objectStore('keys').get('phone');
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => resolve(null);
  });
  const found = await get();
  if (found) return found;
  const pair = await make();
  await new Promise((resolve) => {
    const tx = db.transaction('keys', 'readwrite');
    tx.objectStore('keys').put(pair, 'phone');
    tx.oncomplete = tx.onerror = resolve;
  });
  return pair;
}

let signer = null;
async function pickSigner() {
  if (framed) {
    try {
      await loaderSigner.pub();
      return loaderSigner;
    } catch {
      // not inside the loader after all
    }
  }
  return ownSigner;
}

// --- Screens -----------------------------------------------------------------------------------

function screen(id) {
  for (const s of ['gate', 'home', 'settings']) $(s).hidden = s !== id;
}
function status(text, tone = '') {
  $('status').textContent = text;
  $('status').className = `status ${tone}`;
}
function gate(panel) {
  screen('gate');
  for (const p of ['pairing', 'refused']) $(p).hidden = p !== panel;
}

let toastTimer = null;
function toast(head, text) {
  $('toastHead').textContent = head;
  $('toastText').textContent = text;
  $('toast').hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => ($('toast').hidden = true), 4000);
}

function applyTheme(theme) {
  if (!THEMES.includes(theme)) return;
  document.documentElement.dataset.theme = theme;
  for (const id of open.keys()) toApp(id, { op: 'theme', theme });
  for (const b of document.querySelectorAll('[data-theme-choice]')) b.setAttribute('aria-checked', String(b.dataset.themeChoice === theme));
  try {
    localStorage.setItem('edgemobile.theme', theme);
  } catch {
    // storage blocked
  }
}

// --- The connection ---------------------------------------------------------------------------

let ws = null;
let send = () => {};
let wasIn = false;
let refused = false;
let wait = 1000;

function connect() {
  status('Connecting to your game…');
  ws = new WebSocket(`${location.protocol === 'https:' ? 'wss' : 'ws'}://${location.host}/ws`);
  const socket = ws;
  send = (m) => socket.readyState === WebSocket.OPEN && socket.send(JSON.stringify(m));
  ws.onmessage = (e) => {
    const m = JSON.parse(e.data);
    if (m.t === 'challenge') {
      hello(m.challenge).catch((err) => {
        status(`Could not sign in: ${err.message}`, 'bad');
        socket.close();
      });
    } else handle(m);
  };
  ws.onclose = () => {
    failCalls('Lost the connection to your game.');
    if (refused || !wasIn) return;
    gate(null);
    status(`Lost the connection to your game. Trying again in ${Math.round(wait / 1000)} s…`, 'bad');
    setTimeout(connect, wait);
    wait = Math.min(wait * 2, 10000);
  };
}

async function hello(challenge) {
  if (session) return send({ t: 'hello', session });
  signer ??= await pickSigner();
  const [pub, sig] = await Promise.all([signer.pub(), signer.sign(challenge)]);
  send({ t: 'hello', pub, sig, ...(key ? { key } : {}) });
  key = null; // used once, whatever happens
}

function handle(m) {
  switch (m.t) {
    case 'code':
      gate('pairing');
      $('code').textContent = `${m.code.slice(0, 3)} ${m.code.slice(3)}`;
      status('Waiting for the game to allow this phone…');
      break;
    case 'refused':
      refused = true;
      gate('refused');
      status('Not connected', 'bad');
      break;
    case 'in':
      wasIn = true;
      wait = 1000;
      if ($('settings').hidden) screen('home');
      for (const id of open.keys()) send({ t: 'app-open', app: id });
      break;
    case 'apps':
      renderApps(m.apps);
      break;
    case 'app-result': {
      const call = calls.get(m.id);
      if (!call) break;
      calls.delete(m.id);
      toApp(call.app, { op: 'result', id: call.appId, ok: m.ok, value: m.value, error: m.error });
      break;
    }
    case 'app-event':
      toApp(m.app, { op: 'event', event: m.event, data: m.data });
      break;
    case 'theme':
      applyTheme(m.theme);
      break;
    case 'tick':
      send({ t: 'tock', at: m.at });
      home(m);
      break;
  }
}

// --- The home screen -------------------------------------------------------------------------

const RAIN = { light: 'Light rain', heavy: 'Heavy rain' };
let lastSeconds = null;

/** Draws Night City's clock, date, district and rain. No game time: the main menu. */
function home({ seconds, district, rain }) {
  const live = typeof seconds === 'number';
  if (live) lastSeconds = seconds;
  $('time').classList.toggle('dim', !live);
  $('where').textContent = live ? [district, RAIN[rain]].filter(Boolean).join(' · ') || 'Night City' : 'No signal from Night City';
  if (lastSeconds === null) return;
  const days = Math.floor(lastSeconds / 86400);
  const h = Math.floor((lastSeconds % 86400) / 3600);
  const min = Math.floor((lastSeconds % 3600) / 60);
  $('clock').textContent = `${String(h).padStart(2, '0')}:${String(min).padStart(2, '0')}`;
  // The game has no calendar date: day 0 of the playthrough is 1 January 2077.
  const date = new Date(Date.UTC(2077, 0, 1 + days));
  $('date').textContent = date.toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' });
}

// --- Mobile apps -----------------------------------------------------------------------------
// Each app runs in a sandboxed frame (docs/design.md, "C1 plan"): an origin of its own, so it
// cannot read this page's session or the loader's key. It talks to this page by messages only
// (/mobile.js), and this page passes its calls to its package on the PC over the WebSocket.

const calls = new Map(); // WebSocket call id -> { app, appId }
let nextCall = 1;

// The home screen's pages: 16 places each (four rows of four), the installed apps in order and
// Settings last. More than one page: swiped sideways (dragged with the mouse in the game), with
// a dot for each page.
const PER_PAGE = 16;

function renderApps(list) {
  apps = Array.isArray(list) ? list : [];
  const pages = $('apps');
  const was = currentPage();
  const buttons = [];
  for (const a of apps) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'app';
    btn.dataset.app = a.id;
    btn.setAttribute('aria-label', a.badge ? `${a.name}, ${a.badge} new` : a.name);
    const icon = document.createElement('img');
    icon.className = 'icon';
    icon.alt = '';
    if (a.icon) icon.src = a.icon;
    const label = document.createElement('span');
    label.className = 'label';
    label.textContent = a.name;
    btn.append(icon, label);
    if (a.badge) {
      const badge = document.createElement('span');
      badge.className = 'badge';
      badge.setAttribute('aria-hidden', 'true');
      badge.textContent = a.badge > 99 ? '99+' : String(a.badge);
      btn.append(badge);
    }
    btn.addEventListener('click', () => showApp(a.id));
    buttons.push(btn);
  }
  buttons.push($('openSettings'));
  const count = Math.max(1, Math.ceil(buttons.length / PER_PAGE));
  const made = [];
  for (let p = 0; p < count; p++) {
    const page = document.createElement('div');
    page.className = 'page';
    page.setAttribute('role', 'group');
    page.setAttribute('aria-label', `Page ${p + 1} of ${count}`);
    page.append(...buttons.slice(p * PER_PAGE, (p + 1) * PER_PAGE));
    made.push(page);
  }
  pages.replaceChildren(...made);
  const dots = $('dots');
  dots.replaceChildren(...made.map((_, i) => {
    const d = document.createElement('button');
    d.type = 'button';
    d.setAttribute('aria-label', `Page ${i + 1}`);
    d.addEventListener('click', () => toPage(i));
    return d;
  }));
  dots.hidden = count < 2;
  toPage(Math.min(was, count - 1), 'instant');
  $('appsHint').hidden = apps.length > 0;
  // An app that was removed while open closes.
  for (const id of [...open.keys()]) if (!apps.some((a) => a.id === id)) closeApp(id);
}

function currentPage() {
  const pages = $('apps');
  return pages.clientWidth ? Math.round(pages.scrollLeft / pages.clientWidth) : 0;
}
function toPage(i, behavior = 'smooth') {
  const pages = $('apps');
  pages.scrollTo({ left: i * pages.clientWidth, behavior });
  markPage(i);
}
function markPage(i = currentPage()) {
  for (const [n, d] of [...$('dots').children].entries()) d.setAttribute('aria-current', String(n === i));
}
$('apps').addEventListener('scroll', () => markPage(), { passive: true });

// A mouse (the phone in the game) has no swipe: dragging the pages does the same. A drag of more
// than a few pixels is a swipe, not a click on the app under it.
{
  const pages = $('apps');
  let drag = null;
  pages.addEventListener('pointerdown', (e) => {
    if (e.pointerType !== 'mouse' || e.button !== 0 || $('dots').hidden) return;
    drag = { x: e.clientX, left: pages.scrollLeft, page: currentPage(), moved: false };
  });
  pages.addEventListener('pointermove', (e) => {
    if (!drag) return;
    const dx = e.clientX - drag.x;
    if (!drag.moved && Math.abs(dx) > 6) {
      drag.moved = true;
      pages.classList.add('dragging');
      try {
        pages.setPointerCapture(e.pointerId);
      } catch {
        // a pointer the browser no longer knows
      }
    }
    if (drag.moved) pages.scrollLeft = drag.left - dx;
  });
  let swallowUntil = 0;
  const end = (e) => {
    if (!drag) return;
    const { moved, page, x } = drag;
    drag = null;
    pages.classList.remove('dragging');
    if (!moved) return;
    const dx = e.clientX - x;
    const last = $('dots').children.length - 1;
    toPage(Math.abs(dx) > 40 ? Math.max(0, Math.min(last, page + (dx < 0 ? 1 : -1))) : page);
    swallowUntil = performance.now() + 250;
  };
  pages.addEventListener('pointerup', end);
  pages.addEventListener('pointercancel', end);
  // The click that ends a drag opens nothing.
  pages.addEventListener('click', (c) => {
    if (performance.now() < swallowUntil) {
      c.stopPropagation();
      c.preventDefault();
    }
  }, { capture: true });
}

// Opening an app: its frame is made the first time, then kept while the player goes home or to
// another app, so it comes back as it was. Past MAX_OPEN, the one used longest ago closes.
let used = 0;
function showApp(id) {
  const a = apps.find((x) => x.id === id);
  if (!a) return;
  let o = open.get(id);
  if (!o) {
    const frame = document.createElement('iframe');
    frame.title = a.name;
    frame.setAttribute('sandbox', 'allow-scripts allow-forms');
    frame.setAttribute('referrerpolicy', 'no-referrer');
    frame.dataset.app = id;
    frame.src = a.entry;
    $('appFrames').append(frame);
    o = { app: a, frame, used: 0 };
    open.set(id, o);
    send({ t: 'app-open', app: id });
  }
  o.used = ++used;
  if (shown && shown !== id) toApp(shown, { op: 'event', event: 'visible', data: false });
  if (shown !== id) toApp(id, { op: 'event', event: 'visible', data: true });
  shown = id;
  for (const [k, x] of open) {
    x.frame.hidden = k !== id;
    // The shown app's frame is #appFrame.
    if (k === id) x.frame.id = 'appFrame';
    else x.frame.removeAttribute('id');
  }
  $('app').hidden = false;
  while (open.size > MAX_OPEN) {
    const oldest = [...open.entries()].filter(([k]) => k !== id).sort((p, q) => p[1].used - q[1].used)[0];
    closeApp(oldest[0]);
  }
}

/** Back to the home screen. The open apps stay open behind it. */
function goHome() {
  if (shown) toApp(shown, { op: 'event', event: 'visible', data: false });
  shown = null;
  $('app').hidden = true;
  for (const x of open.values()) x.frame.removeAttribute('id');
}

/** The next (+1) or previous (-1) app, in home screen order, cycling. */
function stepApp(d) {
  if (apps.length < 2 || !shown) return;
  const i = apps.findIndex((a) => a.id === shown);
  showApp(apps[(i + d + apps.length) % apps.length].id);
}

/** Closes one app: its frame goes, and its package stops sending it events. */
function closeApp(id) {
  const o = open.get(id);
  if (!o) return;
  send({ t: 'app-close', app: id });
  for (const [n, c] of calls) if (c.app === id) calls.delete(n);
  o.frame.remove();
  open.delete(id);
  if (shown === id) goHome();
}

// Sharing, for an app (mobile.share): the phone's own share sheet, on a real phone only. What is
// shared is what the app hands over, out of the phone to the app the player picks; nothing
// names the PC or its address. The app's tap activates this frame too, so the sheet may open.
const SHARE_TYPES = ['image/png', 'image/jpeg', 'image/webp'];
function canShare() {
  if (inGame || typeof navigator.share !== 'function' || typeof navigator.canShare !== 'function') return false;
  try {
    return navigator.canShare({ files: [new File([new Uint8Array(1)], 'post.png', { type: 'image/png' })] });
  } catch {
    return false;
  }
}
async function shareFor(app, m) {
  const reply = (ok, value, error) => toApp(app, { op: 'result', id: m.id, ok, value, error });
  if (!canShare()) return reply(false, null, 'Sharing works on your phone, not in the game.');
  const files = (Array.isArray(m.files) ? m.files : []).filter((f) => f instanceof File && SHARE_TYPES.includes(f.type) && f.size <= 8 * 1024 * 1024).slice(0, 1);
  const data = { title: String(m.title ?? '').slice(0, 200), text: String(m.text ?? '').slice(0, 2000), ...(files.length ? { files } : {}) };
  try {
    await navigator.share(data);
    reply(true, true);
  } catch (err) {
    if (err?.name === 'AbortError') reply(true, false);
    else reply(false, null, err?.name === 'NotAllowedError' ? 'Tap Share again: the phone allows sharing only right after a tap.' : `The phone could not share: ${err?.message ?? err}`);
  }
}

// Calling and texting, for an app (mobile.dial, mobile.message): the phone's own dialer or
// messages, opened with the number filled in; the player still presses call or send. On a real
// phone only. Opened from the whole page (target _top), as the dock's buttons are: a tel: link
// inside a frame shows the browser's broken-page picture (the M1 test).
function phoneLink(app, m) {
  const reply = (ok, value, error) => toApp(app, { op: 'result', id: m.id, ok, value, error });
  if (inGame) return reply(false, null, 'Calls and texts work on your phone, not in the game.');
  const number = String(m.number ?? '').replace(/[\s().-]/g, '');
  if (!/^\+?[0-9*#]{2,20}$/.test(number)) return reply(false, null, 'That is not a phone number.');
  const text = m.op === 'message' && m.text ? `?body=${encodeURIComponent(String(m.text).slice(0, 1000))}` : '';
  const a = document.createElement('a');
  a.href = `${m.op === 'dial' ? 'tel' : 'sms'}:${number}${text}`;
  a.target = '_top';
  document.body.append(a);
  a.click();
  a.remove();
  reply(true, true);
}

function toApp(id, msg) {
  const frame = open.get(id)?.frame;
  if (!frame?.contentWindow) return;
  // The frame's origin is opaque, so it cannot be named: '*' goes to that one frame only.
  frame.contentWindow.postMessage({ mobile: 1, ...msg }, '*');
}

function failCalls(error, app = null) {
  for (const [id, c] of calls) {
    if (app && c.app !== app) continue;
    toApp(c.app, { op: 'result', id: c.appId, ok: false, error });
    calls.delete(id);
  }
}

// Messages from the apps' frames: each is taken only from the frame of an open app, and speaks
// for that app alone.
window.addEventListener('message', (e) => {
  const o = [...open.values()].find((x) => x.frame.contentWindow === e.source);
  if (!o) return;
  const app = o.app.id;
  const m = e.data;
  if (!m || m.mobile !== 1) return;
  if (m.op === 'hello') {
    toApp(app, { op: 'init', screen: inGame ? 'game' : 'phone', share: canShare(), theme: document.documentElement.dataset.theme });
  } else if (m.op === 'share') {
    shareFor(app, m);
  } else if (m.op === 'dial' || m.op === 'message') {
    phoneLink(app, m);
  } else if (m.op === 'home') {
    if (shown === app) goHome();
  } else if (m.op === 'key' && m.key === 'Escape') {
    if (shown === app) goHome();
  } else if (m.op === 'open' && typeof m.app === 'string') {
    // Only the shown app may open another, so a hidden one cannot take the screen.
    const ok = shown === app && apps.some((a) => a.id === m.app);
    toApp(app, { op: 'result', id: m.id, ok, value: ok, error: ok ? undefined : 'No such app.' });
    if (ok) showApp(m.app);
  } else if (m.op === 'call' && typeof m.call === 'string') {
    const id = nextCall++;
    calls.set(id, { app, appId: m.id });
    if (ws?.readyState !== WebSocket.OPEN) return failCalls('Not connected to your game.', app);
    send({ t: 'app-call', id, app, call: m.call, args: Array.isArray(m.args) ? m.args : [] });
  }
});

// The home bar. A tap, or a swipe up: home. A swipe sideways along it: the next app (to the
// left) or the previous one (to the right), as phones do; on the bar only, so it never clashes
// with an app that scrolls sideways. In the game, a mouse drag does the same. The keyboard:
// Enter for home, the arrow keys for the other apps.
{
  const bar = $('homeBar');
  let g = null;
  bar.addEventListener('pointerdown', (e) => {
    g = { x: e.clientX, y: e.clientY };
    try {
      bar.setPointerCapture(e.pointerId); // the swipe's end lands here even off the bar
    } catch {
      // a pointer the browser no longer knows
    }
  });
  bar.addEventListener('pointerup', (e) => {
    if (!g) return;
    const dx = e.clientX - g.x;
    const dy = e.clientY - g.y;
    g = null;
    if (Math.abs(dx) > 40 && Math.abs(dx) > Math.abs(dy)) stepApp(dx < 0 ? 1 : -1);
    else if (dy < -30 || (Math.abs(dx) < 12 && Math.abs(dy) < 12)) goHome();
  });
  bar.addEventListener('pointercancel', () => (g = null));
  // A click from the keyboard (no pointer): home.
  bar.addEventListener('click', (e) => {
    if (e.detail === 0) goHome();
  });
  bar.addEventListener('keydown', (e) => {
    if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
      e.preventDefault();
      stepApp(e.key === 'ArrowLeft' ? -1 : 1);
    }
  });
}

// Esc on the phone: home first (from an app or Settings). In an app, /mobile.js passes Esc on
// unless the app keeps it (preventDefault). Whether the game's overlay lets Esc reach the
// phone window is unverified.
function escape() {
  if (shown) goHome();
  else if (!$('settings').hidden) screen('home');
  // On the home screen in the game: EDGEphone's page is told, and in V's hand it puts the phone
  // away (the user's choice, 2026-12-30). Nothing secret goes up: just that Esc was pressed here.
  else if (inGame && window.parent !== window) window.parent.postMessage({ edgemobile: 1, op: 'esc-home' }, '*');
}
window.addEventListener('keydown', (e) => {
  if (e.key !== 'Escape' || e.defaultPrevented) return;
  escape();
});
// Esc pressed in EDGEphone's page around this screen (the keyboard is there until a tap lands in
// here), passed in by that page. Only from the page that holds this screen.
window.addEventListener('message', (e) => {
  if (e.source !== window.parent || window.parent === window) return;
  if (e.data?.edgephone === 1 && e.data.op === 'esc') escape();
  if (e.data?.edgephone === 1 && e.data.op === 'marks') tapMarks = !!e.data.on;
});

// "Show where taps land", a test aid from EDGEmobile's window (taps on the phone in V's hand missed
// their spot in the owner's MB10 run, 2026-12-31): a small ring where each press lands on this page,
// gone after two seconds. Presses inside an open app's frame are the app's, and are not marked.
let tapMarks = false;
document.addEventListener('pointerdown', (e) => {
  if (!tapMarks) return;
  const dot = document.createElement('div');
  dot.className = 'tap-mark';
  dot.style.left = `${e.clientX}px`;
  dot.style.top = `${e.clientY}px`;
  document.body.append(dot);
  setTimeout(() => dot.remove(), 2000);
}, true);

// --- Settings, and the dock -------------------------------------------------------------------

$('openSettings').addEventListener('click', () => screen('settings'));
$('closeSettings').addEventListener('click', () => screen('home'));
for (const b of document.querySelectorAll('[data-theme-choice]')) {
  b.addEventListener('click', () => {
    applyTheme(b.dataset.themeChoice);
    send({ t: 'theme', theme: b.dataset.themeChoice });
  });
}

// Camera: the phone's own camera. The photo stays on the phone; nothing is sent.
$('cam').addEventListener('change', () => {
  if ($('cam').files.length) toast('Camera', 'Photo taken. Nothing was sent to the game.');
  $('cam').value = '';
});
document.querySelector('label[for="cam"]').addEventListener('keydown', (e) => {
  if (e.key === 'Enter' || e.key === ' ') {
    e.preventDefault();
    $('cam').click();
  }
});

connect();
