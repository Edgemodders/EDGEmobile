// Street Log's package: keeps the notes, with Night City's time, in its data folder.
import { api, game, pkg, service } from 'rednode';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

mkdirSync(pkg.dataDir, { recursive: true });
const file = join(pkg.dataDir, 'notes.json');
let notes = [];
try {
  notes = JSON.parse(readFileSync(file, 'utf8'));
} catch {
  // the first start: no notes yet
}

// V in the world: false while the game starts, at the main menu and from the start of every load.
let inWorld = false;
const onState = (s) => (inWorld = !!(s?.connected && s?.world));
game.onState(onState);
game.state().then(onState).catch(() => {});

let unseen = 0; // notes from a real phone, not yet read in the game

/** Night City's time and day, or null while V is not in the world. */
async function gameTime() {
  if (!inWorld) return null;
  try {
    const time = await api.GameInstance.GetTimeSystem(game.instance);
    const seconds = (await time.GetGameTime()).seconds;
    const hh = String(Math.floor((seconds % 86400) / 3600)).padStart(2, '0');
    const mm = String(Math.floor((seconds % 3600) / 60)).padStart(2, '0');
    return { time: `${hh}:${mm}`, day: Math.floor(seconds / 86400) + 1 };
  } catch (err) {
    // A load that started between two calls: not a failure.
    if (/not in the world yet/i.test(err?.message ?? '')) return null;
    throw err;
  }
}

/** Every note, newest first. */
export function list() {
  return notes;
}

/** Adds a note from a screen ('game' or 'phone'), keeps it, and tells every screen. */
export async function add(text, screen) {
  const note = { text, when: await gameTime(), from: screen };
  notes = [note, ...notes].slice(0, 200);
  writeFileSync(file, JSON.stringify(notes, null, 2));
  service.emit('mobile', { event: 'notes', data: notes });
  if (screen === 'phone') {
    unseen += 1;
    service.emit('mobile', { event: 'badge', data: { count: unseen } });
  }
  return notes;
}

/** Street Log was opened in the game: the badge goes. */
export function looked() {
  unseen = 0;
  service.emit('mobile', { event: 'badge', data: { count: 0 } });
}
