// Writes a drawn mark as its dossier's portrait: 1024 pixels across, WebP quality 90 (what
// tools/chooms/dossiers.mjs makes). With --preview <file>, writes a 64-pixel PNG as well, to see it
// at the size of a profile picture.
//   node tools/chooms/marks/render.mjs <id> [--preview <file.png>]
import { createRequire } from 'node:module';
import { mkdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const sharp = createRequire(join(here, '..', 'package.json'))('sharp');
const [id, flag, preview] = process.argv.slice(2);
if (!id) throw new Error('usage: node tools/chooms/marks/render.mjs <id> [--preview <file.png>]');
const svg = join(here, `${id}.svg`);
const out = join(here, '..', '..', '..', 'chooms', 'dossiers', id, 'portrait.webp');
mkdirSync(dirname(out), { recursive: true });
await sharp(svg, { density: 144 }).resize(1024, 1024).webp({ quality: 90 }).toFile(out);
console.log(`wrote ${out}`);
if (flag === '--preview' && preview) {
  await sharp(svg, { density: 72 }).resize(64, 64).png().toFile(preview);
  console.log(`wrote ${preview}`);
}
