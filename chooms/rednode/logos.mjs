// The game's own logos as the profile pictures of the gangs and corporations (docs/design.md,
// "Logos from the game"), read on the player's PC through REDbridge: nothing from the game ships
// with Chooms!. Each account's faction record (roster.json's faction, or a gang's first
// affiliation) names its part in the game's gang_logos atlas (the record's iconPath, such as
// logo_maelstrom); the atlas's texture is decoded once, each part cut out and kept in the
// package's data folder, and later starts use those files without REDbridge.

import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { crop, decodePng, encodePng } from './png.mjs';

export const ATLAS = 'base\\gameplay\\gui\\common\\icons\\gang_logos.inkatlas';
const DIR = 'logos';

/** The faction record whose logo an account takes, or null. */
export const factionOf = (a) => a.faction ?? a.affiliations?.[0] ?? null;

/** What was read before: { made: { id: 'logos/<id>.png' }, none: [ids with no logo in the game] }. */
export function loadLogos(dataDir) {
  try {
    const k = JSON.parse(readFileSync(join(dataDir, DIR, 'logos.json'), 'utf8'));
    const made = Object.fromEntries(Object.entries(k.made ?? {}).filter(([, rel]) => existsSync(join(dataDir, rel))));
    return { made, none: k.none ?? [] };
  } catch {
    return { made: {}, none: [] };
  }
}

/** The accounts still without a logo that the game might have. */
export function wanted(roster, known) {
  return roster.filter((a) => factionOf(a) && !known.made[a.id] && !known.none.includes(a.id));
}

// The atlas's first texture slot (its full size): the texture's game path and each part's
// rectangle, in UV coordinates (0 to 1).
function atlasParts(json) {
  const find = (o) => {
    if (!o || typeof o !== 'object') return null;
    if (o.$type === 'inkTextureSlot') return o;
    for (const v of Object.values(o)) {
      const r = find(v);
      if (r) return r;
    }
    return null;
  };
  const slot = find(typeof json === 'string' ? JSON.parse(json) : json);
  const texture = slot?.texture?.DepotPath?.$value;
  if (!texture) throw new Error('the logo atlas has no texture');
  const parts = new Map();
  for (const p of slot.parts ?? []) {
    const name = p.partName?.$value;
    const r = p.clippingRectInUVCoords;
    if (name && r) parts.set(name, r);
  }
  return { texture, parts };
}

/**
 * Reads the logos the game has for the accounts that lack one.
 * bridge: REDnode's kernel.bridge() (call(method, params)); iconOf(faction): the record's iconPath,
 * from TweakDB. Returns { made, none } as loadLogos does, with what was added, and saves it.
 */
export async function readLogos({ bridge, iconOf, roster, dataDir }) {
  const known = loadLogos(dataDir);
  const todo = wanted(roster, known);
  if (!todo.length) return { ...known, added: [] };
  const icons = new Map();
  for (const a of todo) {
    // A record whose iconPath is None has no logo in the game; a record not read (null) is tried
    // again next time.
    const icon = await iconOf(factionOf(a));
    if (icon === 'None' || icon === '') known.none.push(a.id);
    else if (icon) icons.set(a.id, String(icon));
  }
  const added = [];
  if (icons.size) {
    const json = await bridge.call('cr2w.toJson', { path: ATLAS });
    const { texture, parts } = atlasParts(json.json ?? json);
    mkdirSync(join(dataDir, DIR), { recursive: true });
    const tmp = join(dataDir, DIR, 'atlas.tmp.png');
    try {
      await bridge.call('texture.toPng', { path: texture, outFile: tmp });
      const img = decodePng(readFileSync(tmp));
      for (const [id, icon] of icons) {
        const r = parts.get(icon);
        if (!r) {
          known.none.push(id);
          continue;
        }
        const left = Math.round(r.Left * img.width);
        const top = Math.round(r.Top * img.height);
        const part = crop(img, left, top, Math.round(r.Right * img.width) - left, Math.round(r.Bottom * img.height) - top);
        if (!part.width || !part.height) {
          known.none.push(id);
          continue;
        }
        const rel = `${DIR}/${id}.png`;
        writeFileSync(join(dataDir, rel), encodePng(part));
        known.made[id] = rel;
        added.push(id);
      }
    } finally {
      rmSync(tmp, { force: true });
    }
  }
  mkdirSync(join(dataDir, DIR), { recursive: true });
  writeFileSync(join(dataDir, DIR, 'logos.json'), JSON.stringify({ made: known.made, none: known.none }, null, 2));
  return { ...known, added };
}
