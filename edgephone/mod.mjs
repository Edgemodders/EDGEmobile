// EDGEphone's Node mod: the phone in V's hand (docs/design.md, "Phone clip"; the user's choice of
// 2026-12-26). When the player picks "In V's hand" in EDGEmobile's window and asks to take the phone
// out, V plays the phone clip from EDGEphone.archive (edgephone\workspots\phone.workspot, built by
// tools/edgephone/build-archive.mjs), and this package's page is drawn on the phone in V's right
// hand with world.surface (REDnode #67, route C), at the place EDGEmobile keeps. Putting it away plays
// the clip of putting it away, then lets V go.
//
// A key (REDnode #77's ui.hotkey, F6 unless the player changes it in the Mod Manager) takes the phone
// out and puts it away, as EDGEmobile's window does. With the phone out, EDGEphone takes the mouse
// (ui.takeMouse, the solo permission) and draws its page with input (REDnode #78), so the player taps
// the screen in V's hand. While it holds the mouse REDnode does not pass the key on, so Esc on the
// phone's home screen puts it away; a player who gives the mouse back (F10, a click away) keeps the
// phone out to look at, and the key puts it away. Without solo, the phone is to look at only.
// The user's choices of 2026-12-30.

import { api, channel, game, service, ui, world } from 'rednode';

const WORKSPOT = 'edgephone\\workspots\\phone.workspot';
const CLIP_IN = 'phone_ws_v'; // taking it out; phone_ws_v_loop, holding it, follows by itself
const CLIP_OUT = 'phone_ws_v_out'; // putting it away; phone_ws_v_out_loop, standing still, follows
const OUT_MS = 3533 + 150; // the clip of putting it away, into its still hold
// The clip of taking it out lasts 3.53 s (phone_ws_v.anims): the phone is in the hand at 0.83 s and
// still moving up until the end. The page is drawn only once it rests in the hold, and cleared before
// the clip of putting it away starts: drawn while it moved, the page lagged behind the phone and the
// phone's own screen showed at its edges (the owner's MB10 run, 2026-12-31).
export const IN_MS = 3533 + 100;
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
let mouse = false; // EDGEphone holds the mouse, for taps on the screen in V's hand
let mouseAsked = false; // asked once for this time the phone is out
let outAt = 0; // when the clip of taking it out started
let held = false; // the phone reached V's hand this time
// The clip puts the phone in V's hand 0.83 s in. With none there after this, the clip did not play
// (Take out pressed with a game menu open: the workspot started, V's hand stayed empty; EDGEweb's
// run of 2026-12-31): EDGEphone lets go and says so, rather than wait for a phone that never comes.
export const HAND_WAIT_MS = 4000;

const report = (text) => {
  console.log(`In V's hand: ${text}`);
  mobile?.handStatus(text).catch(() => {});
};

// Take out or put away, kept by EDGEmobile like its window's buttons (it tells this mod back).
const ask = (want) => mobile?.handAsk(want).catch((err) => report(`failed: ${err.message}`));
// On screen, the same key shows and hides EDGEphone, as REDnode's app key does (ui.toggleView,
// REDnode 0.107.4; the owner's wish from MB10's step 10, 2026-12-31). An older REDnode has no such
// call, and the key does nothing there.
const toggle = () => {
  if (hand.mode !== 'hand') {
    if (typeof ui.toggleView === 'function') ui.toggleView().catch((err) => console.log(`The phone's key on screen: ${err.message}`));
    return;
  }
  ask(hand.want === 'out' ? 'away' : 'out');
};

// The key. Its name and any problem (taken by another package) are shown in EDGEmobile's window.
// F6: no key the game's input files name (P, first chosen, is the game's perks key, so a press did
// both; EDGEweb's run of 2026-12-31, and the user's choice the same day of a key the game does not use).
const KEY_DEFAULT = 'F6';
const key = ui.hotkey('phone', { name: 'Take out or put away the phone in V\'s hand', default: KEY_DEFAULT });
key.on('down', toggle);
const tellKey = () => mobile?.handKey({ key: key.key ?? null, problem: key.problem ?? null }).catch(() => {});
key.ready?.then(tellKey).catch(() => {});
key.onChange?.(tellKey);

// The mouse: given back by REDnode when a save loads, a menu opens, or the player takes it.
ui.onMouse?.((taken) => {
  mouse = !!taken;
});

// The page draws itself for the hand (the screen alone, filling the window) or for the screen.
// `drawn`: the page is on the phone in V's hand; in that mode the window shows nothing otherwise
// (pinned to the HUD, the bare page stood at its flat place before and after; the owner's MB10 run).
const tellPage = () => channel.post({ type: 'mode', mode: hand.mode, out, drawn: !!followed, marks: !!hand.marks });
channel.on((m) => {
  if (m?.type === 'hello') tellPage();
  // Esc on the phone's home screen, in V's hand: put it away.
  if (m?.type === 'esc-home' && hand.mode === 'hand' && hand.want === 'out') ask('away');
});

async function connect() {
  try {
    mobile ??= await service.connect('edgemobile');
    mobile.$on('hand', (h) => apply(h).catch((err) => report(`failed: ${err.message}`)));
    tellKey();
    await apply(await mobile.hand());
  } catch (err) {
    mobile = null;
    setTimeout(connect, 5000); // EDGEmobile is off, or starting
  }
}

// EDGEmobile keeps the key's report only while it runs: after it was switched off and on (the
// connection kept) its window said "No key for the phone yet" until EDGEphone restarted (EDGEweb's
// run, 2026-12-31). So EDGEphone looks every few seconds and tells it again when it differs.
export const KEY_CHECK_MS = 5000;
setInterval(() => {
  mobile?.hand().then((h) => {
    if (h && ((h.key ?? null) !== (key.key ?? null) || (h.keyProblem ?? null) !== (key.problem ?? null))) tellKey();
  }).catch(() => {});
}, KEY_CHECK_MS).unref?.();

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
  // A game menu, the pause menu, a scene or photo mode: not now. The workspot started there waited,
  // paused with the game, and played the moment the menu closed (EDGEweb's run of 2026-12-31).
  const st = await game.state().catch(() => null);
  if (st && (st.menu || st.pauseMenu || st.scene || st.photoMode)) {
    report("close the game's menu first: V takes the phone out only in the world");
    ask('away');
    return;
  }
  busy = true;
  try {
    const r = await world.useWorkspot('player', { workspot: WORKSPOT, entry: CLIP_IN, ...HELD });
    if (!r?.started) return report(`V did not take the phone out: ${r?.why ?? 'the workspot did not start'}`);
    out = true;
    outAt = Date.now();
    held = false;
    tellPage();
    report('V takes the phone out');
    clearInterval(timer);
    timer = setInterval(tick, 250);
    // Its own timer, not the looks at the hand, which wait while the game is paused.
    const at = outAt;
    setTimeout(() => {
      if (out && !held && outAt === at) giveUp().catch(() => {});
    }, HAND_WAIT_MS + 250);
  } finally {
    busy = false;
  }
  // Asked to put it away meanwhile.
  if (hand.want === 'away' || hand.mode !== 'hand') await putAway();
}

// Before the clip of putting it away: the page off the phone and the cursor given back, so nothing
// lags behind the moving phone.
async function hide() {
  clearInterval(timer);
  timer = null;
  followed = null;
  drawnFace = '';
  await world.clearSurface().catch(() => false);
  if (mouse) await giveMouse();
  tellPage();
}

async function putAway() {
  busy = true;
  try {
    await hide();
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
  mouseAsked = false;
  await world.clearSurface().catch(() => false);
  if (mouse) await giveMouse();
  tellPage();
}

// Once the phone is in V's hand: the mouse, so the player can tap its screen. Asked once each time
// the phone comes out. First REDnode's immersive mode (0.107.4, the `immersive` permission; the
// owner's ask after MB10, 2026-12-31): only EDGEphone shows, no launcher or tools, and a click beside
// the phone changes nothing. Where that is not there (an older REDnode) or not allowed, the mouse
// with solo mode as before. Refused both ways, the phone is to look at only.
let mouseBy = null; // 'immersive' or 'solo', while EDGEphone holds the mouse
let immersiveOld = false; // this REDnode has no immersive mode (before 0.107.4)
async function immersive(on) {
  if (on) immersiveOld = false;
  if (typeof ui.immersive !== 'function') {
    immersiveOld = true;
    return false;
  }
  return ui.immersive(on).catch((err) => {
    if (/0\.107\.4|needs REDnode/i.test(err?.message ?? '')) immersiveOld = true;
    return false;
  });
}
async function takeMouse() {
  mouseAsked = true;
  let by = (await immersive(true)) ? 'immersive' : null;
  if (!by && (await ui.takeMouse(true).catch(() => false))) by = 'solo';
  if (!out) {
    if (by) await giveMouse(by); // put away meanwhile
    return;
  }
  mouse = !!by;
  mouseBy = by;
  const better = immersiveOld ? 'REDnode 0.107.4 or later hides REDnode\'s tools meanwhile' : 'allow EDGEphone immersive mode in the Mod Manager to hide REDnode\'s tools meanwhile';
  report(by === 'immersive' ? 'V holds the phone: tap its screen; Esc on the home screen puts it away'
    : by === 'solo' ? `V holds the phone: tap its screen; Esc on the home screen puts it away (${better})`
      : immersiveOld ? 'V holds the phone, to look at only: allow EDGEphone solo mode in the Mod Manager to tap its screen (or update REDnode to 0.107.4 and allow immersive mode)'
        : 'V holds the phone, to look at only: allow EDGEphone immersive mode in the Mod Manager to tap its screen');
}
async function giveMouse(by = mouseBy) {
  mouse = false;
  mouseBy = null;
  if (by === 'immersive') await immersive(false);
  else await ui.takeMouse(false).catch(() => false);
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

// No phone in V's hand HAND_WAIT_MS after taking it out: say so and go back to away first, then let
// go of the workspot (a call that may wait while the game is paused).
async function giveUp() {
  if (!out || held) return;
  const going = letGo(); // the phone counts as away at once, so EDGEmobile's "away" plays no clip
  report("V did not take the phone out (a game menu or a scene may have been open): try again in the world");
  ask('away');
  await going;
  await world.stopWorkspot('player').catch(() => false);
}

// Every 250 ms while V holds it: the phone in V's right hand (the clip puts it there 0.83 s in and
// takes it at the end), and the page drawn on it.
async function follow() {
  if (!out) return;
  const v = await api.GetPlayer(game.instance);
  const ts = await api.GameInstance.GetTransactionSystem(game.instance);
  const item = v ? await ts.GetItemInSlot(v, SLOT).catch(() => null) : null;
  const id = item ? String((await item.GetEntityID())?.hash ?? '') : null;
  if (id) held = true;
  if (!id && !held && Date.now() - outAt > HAND_WAIT_MS) return giveUp();
  if (id && Date.now() - outAt < IN_MS) return; // still coming up: drawn once it rests in the hold
  if (id === followed) return;
  followed = id || null;
  if (followed) {
    await draw(followed);
    tellPage();
    if (!mouseAsked) await takeMouse();
  } else {
    await world.clearSurface().catch(() => false);
    tellPage();
  }
}

let drawnFace = ''; // the face last drawn, to draw again only when EDGEmobile's window moves it
async function draw(entity) {
  const f = hand.face;
  if (!f) return;
  drawnFace = JSON.stringify(f);
  // No window named: this package's page, EDGEphone's screen. With input, taps on it reach the page
  // while the overlay has the mouse (REDnode #78).
  await world.surface({ entity, offset: f.offset, euler: f.euler, size: f.size, input: true });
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
