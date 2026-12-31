// Street Log's package: keeps the notes in its data folder.
import { pkg } from 'rednode';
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

/** Every note, newest first. */
export function list() {
  return notes;
}

/** Adds a note from a screen ('game' or 'phone') and keeps it. */
export async function add(text, screen) {
  const note = { text, when: null, from: screen };
  notes = [note, ...notes].slice(0, 200);
  writeFileSync(file, JSON.stringify(notes, null, 2));
  return notes;
}
