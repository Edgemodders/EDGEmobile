// EDGEphone's screen. EDGEmobile's service gives the address of the shell from its server at
// 127.0.0.1, with a local session for its mod's current run. When EDGEmobile restarts (hot
// reload, or switched off and on), its run changes and the phone asks for a new screen.

const { channel, service } = await import('rednode');

// In V's hand (EDGEmobile's setting), EDGEphone's mod draws this page on the phone in V's hand:
// then it is the screen alone, with no frame (window.html, .in-hand).
channel.on((m) => {
  if (m?.type === 'mode') document.body.classList.toggle('in-hand', m.mode === 'hand');
});
channel.post({ type: 'hello' });
const $ = (id) => document.getElementById(id);

// Esc: on the phone's home screen it puts the phone in V's hand away (EDGEphone's mod decides). The
// screen says so from inside its frame; Esc pressed in this page, outside the frame, is passed in.
window.addEventListener('message', (e) => {
  if (e.source !== $('screen').contentWindow) return;
  if (e.data?.edgemobile === 1 && e.data.op === 'esc-home') channel.post({ type: 'esc-home' });
});
window.addEventListener('keydown', (e) => {
  if (e.key !== 'Escape' || e.defaultPrevented || $('screen').hidden) return;
  $('screen').contentWindow?.postMessage({ edgephone: 1, op: 'esc' }, '*');
});
const CHECK_MS = 3000;

let mobile = null;
let run = null;

function wait(text) {
  $('wait').textContent = text;
  $('wait').hidden = false;
  $('screen').hidden = true;
}

async function check() {
  try {
    mobile ??= await service.connect('edgemobile');
    if ((await mobile.run()) === run) return;
    const screen = await mobile.screen();
    run = screen.run;
    $('screen').src = screen.url;
    $('screen').hidden = false;
    $('wait').hidden = true;
  } catch (err) {
    mobile = null;
    run = null;
    wait(`EDGEphone needs EDGEmobile: switch it on in the Mod Manager. (${err.message})`);
  }
}

check();
setInterval(check, CHECK_MS);
