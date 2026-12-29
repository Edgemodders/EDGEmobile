// EDGEphone's Node mod: the phone in V's hand (docs/design.md, "Phone clip"; the user's choice of
// 2026-12-26). When the player picks "In V's hand" in EDGEmobile's window and asks to take the phone
// out, V plays the phone clip from EDGEphone.archive (edgephone\workspots\phone.workspot, built by
// tools/edgephone/build-archive.mjs), and this package's page is drawn on the phone in V's right
// hand with world.surface (REDnode #67, route C), at the place EDGEmobile keeps. Putting it away plays
// the clip of putting it away, then lets V go.
//
// For now the screen on the phone is to look at only (clicks on it: REDnode #78), and the phone is
// taken out from EDGEmobile's window (a key: REDnode #77).

import { api, channel, game, service, world } from 'rednode';

const WORKSPOT = 'edgephone\\workspots\\phone.workspot';
const CLIP_IN = 'phone_ws_v'; // taking it out; phone_ws_v_loop, holding it, follows by itself
const CLIP_OUT = 'phone_ws_v_out'; // putting it away; phone_ws_v_out_loop, standing still, follows
const OUT_MS = 3533 + 150; // the clip of putting it away, into its still hold
const SLOT = 'AttachmentSlots.WeaponRight'; // where the clip puts the phone (Items.crowd_cellphone)
// While V holds the phone: no weapons or fights, and the mouse does not turn the view (it tilted the
// clip's view and aiming took the phone out of the hand; REDcode's findings, 2026-12-14 and 15).
// REDnode gives it all back however the workspot ends, and saves none of it (REDnode 0.98.1, #70).
const HELD = { blockAim: true, restrictions: ['GameplayRestriction.NoCombat', 'GameplayRestriction.NoCameraControl'] };

let mobile = null; // EDGEmobile's service
let hand = { mode: 'screen', face: null, want: 'away' };
let out = false; // V is in the phone workspot
let busy = false; // taking out or putting away
let followed = null; // the phone's entity id (text), while drawn on it
let timer = null;
let inWorld = false;

const report = (text) => {
  console.log(`In V's hand: ${text}`);
  mobile?.handStatus(text).catch(() => {});
};

// The page draws itself for the hand (the screen alone, filling the window) or for the screen.
const tellPage = () => channel.post({ type: 'mode', mode: hand.mode, out });
channel.on((m) => {
  if (m?.type === 'hello') tellPage();
});

async function connect() {
  try {
    mobile ??= await service.connect('edgemobile');
    mobile.$on('hand', (h) => apply(h).catch((err) => report(`failed: ${err.message}`)));
    await apply(await mobile.hand());
  } catch (err) {
    mobile = null;
    setTimeout(connect, 5000); // EDGEmobile is off, or starting
  }
}

async function apply(h) {
  if (!h) return;
  hand = structuredClone(h);
  tellPage();
  if (busy) return; // the current step finishes first; the next change brings the rest
  if ((hand.mode !== 'hand' || hand.want === 'away') && out) return putAway();
  if (hand.mode === 'hand' && hand.want === 'out' && !out) return takeOut();
  if (followed && JSON.stringify(hand.face) !== drawnFace) await draw(followed);
}

async function takeOut() {
  if (!inWorld) return report('load a save first: V is not in the world');
  busy = true;
  try {
    const r = await world.useWorkspot('player', { workspot: WORKSPOT, entry: CLIP_IN, ...HELD });
    if (!r?.started) return report(`V did not take the phone out: ${r?.why ?? 'the workspot did not start'}`);
    out = true;
    tellPage();
    report('V takes the phone out');
    clearInterval(timer);
    timer = setInterval(tick, 250);
  } finally {
    busy = false;
  }
  // Asked to put it away meanwhile.
  if (hand.want === 'away' || hand.mode !== 'hand') await putAway();
}

async function putAway() {
  busy = true;
  try {
    if (await world.jumpWorkspot('player', CLIP_OUT).catch(() => false)) {
      report('V puts the phone away');
      await new Promise((r) => setTimeout(r, OUT_MS));
    }
    await world.stopWorkspot('player').catch(() => false);
  } finally {
    await letGo();
    busy = false;
    report('the phone is away');
  }
  if (hand.mode === 'hand' && hand.want === 'out') await takeOut();
}

/** Ends what this package holds: the surface and the following. The workspot is REDnode's. */
async function letGo() {
  clearInterval(timer);
  timer = null;
  out = false;
  followed = null;
  drawnFace = '';
  await world.clearSurface().catch(() => false);
  tellPage();
}

// One look at a time: a slow answer is not overtaken by the next tick. A load can refuse the calls
// ("V is not in the world yet") before REDnode says V left the world: that is V leaving, not a
// failure. An answer that comes after the phone was let go is old, and says nothing (EDGEweb's run of
// 2026-12-29: eight late failures overwrote "V left the world" in EDGEmobile's window).
let looking = false;
async function tick() {
  if (looking) return;
  looking = true;
  try {
    await follow();
  } catch (err) {
    if (!out) return;
    if (/not in the world/i.test(err.message)) {
      await letGo();
      report('V left the world: the phone is away');
    } else report(`following the phone failed: ${err.message}`);
  } finally {
    looking = false;
  }
}

// Every 250 ms while V holds it: the phone in V's right hand (the clip puts it there 0.83 s in and
// takes it at the end), and the page drawn on it.
async function follow() {
  if (!out) return;
  const v = await api.GetPlayer(game.instance);
  const ts = await api.GameInstance.GetTransactionSystem(game.instance);
  const item = v ? await ts.GetItemInSlot(v, SLOT).catch(() => null) : null;
  const id = item ? String((await item.GetEntityID())?.hash ?? '') : null;
  if (id === followed) return;
  followed = id || null;
  if (followed) await draw(followed);
  else await world.clearSurface().catch(() => false);
}

let drawnFace = ''; // the face last drawn, to draw again only when EDGEmobile's window moves it
async function draw(entity) {
  const f = hand.face;
  if (!f) return;
  drawnFace = JSON.stringify(f);
  // No window named: this package's page, EDGEphone's screen.
  await world.surface({ entity, offset: f.offset, euler: f.euler, size: f.size });
}

game.onState((s) => {
  const now = !!(s?.connected && s?.world);
  if (inWorld && !now && out) {
    // A load or the main menu: REDnode ends the workspot; let go of the rest.
    letGo().catch(() => {});
    report('V left the world: the phone is away');
  }
  inWorld = now;
});
game.state().then((s) => (inWorld = !!(s?.connected && s?.world))).catch(() => {});
connect();
