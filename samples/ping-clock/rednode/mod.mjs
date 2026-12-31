import { api, game, service } from 'rednode';

// Ask the game for nothing while V is not in the world: false while the game starts, at the
// main menu and from the start of every load.
let inWorld = false;
const onState = (s) => (inWorld = !!(s?.connected && s?.world));
game.onState(onState);
game.state().then(onState).catch(() => {});

/** Night City's time: { inWorld, time, day }. Nothing from the world is kept between calls. */
export async function clock() {
  if (!inWorld) return { inWorld: false };
  try {
    const time = await api.GameInstance.GetTimeSystem(game.instance);
    const seconds = (await time.GetGameTime()).seconds;
    const hh = String(Math.floor((seconds % 86400) / 3600)).padStart(2, '0');
    const mm = String(Math.floor((seconds % 3600) / 60)).padStart(2, '0');
    return { inWorld: true, time: `${hh}:${mm}`, day: Math.floor(seconds / 86400) + 1 };
  } catch (err) {
    // A load that started between two calls: V is not in the world any more. Not a failure.
    if (/not in the world yet/i.test(err?.message ?? '')) return { inWorld: false };
    throw err;
  }
}

// News for the app, every 5 seconds: it reaches every screen with the app open.
const timer = setInterval(async () => {
  const now = await clock().catch(() => null);
  if (now) service.emit('mobile', { event: 'clock', data: now });
}, 5000);
timer.unref?.();
