// EDGEmobile's Connect window. The mod (mod.mjs) does the work and sends its whole state over
// the package channel; this page draws it and sends the buttons back.

const { channel } = await import('rednode');
const $ = (id) => document.getElementById(id);

let state = null;
let askedKey = 0;

channel.on((m) => {
  if (m.type === 'state') draw(m);
});

function draw(s) {
  state = s;
  $('error').hidden = !s.error;
  $('error').textContent = s.error ?? '';

  const t = s.tunnel.status;
  $('get').hidden = s.cloudflared.have;
  $('cfVersion').textContent = s.cloudflared.version;
  $('cfSize').textContent = s.cloudflared.mb;
  $('progress').hidden = !s.fetching;
  if (s.fetching) {
    $('progress').setAttribute('max', s.fetching.total);
    $('progress').setAttribute('value', s.fetching.received);
  }
  $('fetch').toggleAttribute('disabled', !!s.fetching);
  $('start').hidden = !s.cloudflared.have || !['off', 'ended'].includes(t);
  $('starting').hidden = t !== 'starting';
  $('ready').hidden = t !== 'ready';

  $('pending').hidden = !s.pending;
  $('scan').hidden = !!s.pending;
  if (s.pending) {
    $('pendingName').textContent = s.pending.name;
    $('pendingCode').textContent = `${s.pending.code.slice(0, 3)} ${s.pending.code.slice(3)}`;
  }
  if (t === 'ready') {
    $('address').textContent = s.tunnel.url;
    if (s.qr) $('qr').innerHTML = s.qr.svg;
    else if (!s.pending) newKey();
  }
  $('autoStart').toggleAttribute('checked', s.autoStart);
  drawHand(s.hand);

  $('phones').replaceChildren(...(s.phones.length ? s.phones.map(phoneRow) : [fine('None yet.')]));
}

// The phone in the game: on screen or in V's hand, and the screen's place on the phone (sliders
// in millimetres and degrees; the mod keeps metres).
const FACE = [
  ['fx', (f) => f.offset[0] * 1000], ['fy', (f) => f.offset[1] * 1000], ['fz', (f) => f.offset[2] * 1000],
  ['fyaw', (f) => f.euler[0]], ['fpitch', (f) => f.euler[1]], ['froll', (f) => f.euler[2]],
  ['fw', (f) => f.size[0] * 1000], ['fh', (f) => f.size[1] * 1000],
];
let sliding = 0; // a slider moved in the last moment: the mod's echo does not move it back
function drawHand(h) {
  if (!h) return;
  $('handMode').setAttribute('value', h.mode);
  $('handBox').hidden = h.mode !== 'hand';
  $('handStatus').textContent = h.status || (h.want === 'out' ? 'Asked EDGEphone to take the phone out.' : '');
  $('handMarks').toggleAttribute('checked', !!h.marks);
  // The row to name: EDGEphone's details in the Mod Manager also have "Key ... Set a key", REDnode's
  // key for opening EDGEphone's window, which the owner took for this one (MB10, 2026-12-31).
  const row = 'in the Mod Manager: EDGEphone, under "Keys EDGEphone listens for while you play", the row "Take out or put away the phone in V\'s hand"';
  $('handKey').textContent = h.key ? `Key: ${h.key} takes the phone out and puts it away. To change it: ${row}.`
    : h.keyProblem ? `No key for the phone: ${h.keyProblem.replace(/[.!?]?\s*$/, '.')} Pick one ${row}.`
      : 'No key for the phone yet (EDGEphone sets one when it starts).';
  if (Date.now() - sliding > 800) for (const [id, get] of FACE) $(id).setAttribute('value', String(Math.round(get(h.face) * 10) / 10));
  $('faceText').textContent = `offset ${h.face.offset.map((n) => n.toFixed(4)).join(', ')} · euler ${h.face.euler.join(', ')} · size ${h.face.size.map((n) => n.toFixed(4)).join(' x ')}`;
}
let faceTimer = null;
function sendFace() {
  sliding = Date.now();
  clearTimeout(faceTimer);
  faceTimer = setTimeout(() => {
    const v = (id) => Number($(id).getAttribute('value') ?? $(id).value);
    channel.post({
      type: 'hand-face',
      face: { offset: [v('fx') / 1000, v('fy') / 1000, v('fz') / 1000], euler: [v('fyaw'), v('fpitch'), v('froll')], size: [v('fw') / 1000, v('fh') / 1000] },
    });
  }, 120);
}
for (const [id] of FACE) {
  $(id).addEventListener('input', (e) => {
    $(id).setAttribute('value', String(e.detail.value));
    sendFace();
  });
}
$('handMode').addEventListener('change', (e) => channel.post({ type: 'hand-mode', mode: e.detail.value }));
$('handTake').addEventListener('click', () => channel.post({ type: 'hand-take' }));
$('handPut').addEventListener('click', () => channel.post({ type: 'hand-put' }));
$('faceReset').addEventListener('click', () => {
  sliding = 0;
  channel.post({ type: 'hand-face-reset' });
});

function newKey() {
  if (Date.now() - askedKey < 3000) return;
  askedKey = Date.now();
  channel.post({ type: 'new-key' });
}

function phoneRow(p) {
  const row = document.createElement('div');
  row.className = `phone${p.online ? ' on' : ''}`;
  const text = document.createElement('div');
  text.className = 'text';
  const name = document.createElement('div');
  name.textContent = p.name;
  const meta = document.createElement('div');
  meta.className = 'meta';
  meta.textContent = p.online ? `online${p.rtt ? ` · round trip ${p.rtt.median} ms` : ''}` : `offline · last seen ${new Date(p.lastSeen).toLocaleString()}`;
  text.append(name, meta);
  const off = document.createElement('rn-button');
  off.setAttribute('variant', 'ghost');
  off.textContent = 'Disconnect';
  off.addEventListener('click', () => channel.post({ type: 'disconnect', id: p.id }));
  row.append(text, off);
  return row;
}

function fine(text) {
  const p = document.createElement('p');
  p.className = 'fine';
  p.textContent = text;
  return p;
}

// The countdown, and a new code when the old one runs out.
setInterval(() => {
  if (!state?.qr || state.pending || state.tunnel.status !== 'ready') return;
  const left = Math.max(0, Math.ceil((state.qr.expires - Date.now()) / 1000));
  $('left').textContent = left;
  if (left === 0) newKey();
}, 500);

$('fetch').addEventListener('click', () => channel.post({ type: 'fetch' }));
$('go').addEventListener('click', () => channel.post({ type: 'start' }));
$('stop').addEventListener('click', () => channel.post({ type: 'stop' }));
$('allow').addEventListener('click', () => channel.post({ type: 'allow' }));
$('deny').addEventListener('click', () => channel.post({ type: 'deny' }));
$('autoStart').addEventListener('change', (e) => channel.post({ type: 'auto-start', on: e.detail.checked }));
$('handMarks').addEventListener('change', (e) => channel.post({ type: 'hand-marks', on: e.detail.checked }));

channel.post({ type: 'hello' });
