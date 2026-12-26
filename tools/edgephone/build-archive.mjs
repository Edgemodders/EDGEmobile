// Builds EDGEphone.archive: V's phone clips and the workspot that plays them, for the phone held in
// V's hand (docs/design.md, "Phone clip"). Run on the developer's PC, with REDbridge; players need
// only the archive, which ships in EDGEmobile's zip (red4ext/.../archive/pc/mod/ is where the zip
// puts it).
//
//   node tools/edgephone/build-archive.mjs [--project <dir>] [--redbridge <REDbridge.exe>]
//        [--game <Cyberpunk 2077 folder>] [--redcode <REDcode checkout>]
//
// The clips are made in REDcode, in a WolvenKit project outside this repo (default
// ..\Projects\EDGEphone): edgephone\anims\phone_ws_v\phone_ws_v.anims (taking the phone out, then
// phone_ws_v_loop, holding it) and edgephone\anims\phone_ws_v_out\phone_ws_v_out.anims (putting it
// away, then phone_ws_v_out_loop, standing still). Their sources and REDcode's records stay there;
// only the packed archive is committed (the user's choice, 2026-12-26).
//
// The workspot is written the way REDnode's world.writeWorkspot writes one (REDnode's
// packages/rednode/src/workspot.ts, the recipe that passed in the game on 2026-11-16): the game's
// arms-crossed workspot read on this PC as the template, one sequence per clip, a fast exit, one
// animation setup on V's skeleton with a hash of its own. It goes to
// edgephone\workspots\phone.workspot in the project, then the project is packed.
//
// The game folder is only read (REDbridge reads the template from it). The pack goes to a folder
// this script makes; nothing is cleared (the owner's rule, 2026-12-26).
import { createRequire } from 'node:module';
import { copyFileSync, existsSync, mkdirSync, mkdtempSync, readdirSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url));
const REPO = join(HERE, '..', '..');
const MODDING = join(REPO, '..');
const args = process.argv.slice(2);
const opt = (name, dflt) => (args.includes(name) ? args[args.indexOf(name) + 1] : dflt);
const project = opt('--project', join(MODDING, 'Projects', 'EDGEphone'));
const exe = opt('--redbridge', join(MODDING, 'REDbridge', 'src', 'REDbridge', 'bin', 'Release', 'net10.0', 'win-x64', 'REDbridge.exe'));
const game = opt('--game', 'E:\\SteamLibrary\\steamapps\\common\\Cyberpunk 2077');
const redcode = opt('--redcode', join(MODDING, 'REDcode'));

const TEMPLATE = 'base\\workspots\\common\\ground\\generic__stand_ground_arms_crossed__stand_around__02.workspot';
const RIG = 'base\\characters\\entities\\player\\player_woman_skeleton.rig';
const WORKSPOT = 'edgephone\\workspots\\phone.workspot';
const SET_IN = 'edgephone\\anims\\phone_ws_v\\phone_ws_v.anims';
const SET_OUT = 'edgephone\\anims\\phone_ws_v_out\\phone_ws_v_out.anims';
// In order: a clip that does not loop plays once, then the next one follows.
const CLIPS = [
  { set: SET_IN, anim: 'phone_ws_v', loop: false }, // taking the phone out
  { set: SET_IN, anim: 'phone_ws_v_loop' }, // holding it, until a jump
  { set: SET_OUT, anim: 'phone_ws_v_out', loop: false }, // putting it away
  { set: SET_OUT, anim: 'phone_ws_v_out_loop' }, // standing still, until the workspot ends
];

for (const [what, p] of [['the project', project], ['REDbridge', exe], ['the game', game], ['REDcode', redcode]]) {
  if (!existsSync(p)) throw new Error(`${what} is not at ${p}`);
}
const archiveDir = join(project, 'source', 'archive');
for (const set of [SET_IN, SET_OUT]) if (!existsSync(join(archiveDir, set))) throw new Error(`${set} is not in ${archiveDir}`);

const { BridgeClient } = createRequire(join(redcode, 'extensions', 'redcode', 'package.json'))('./dist/bridgeClient.js');
const bridge = new BridgeClient({ exe, gamePath: game });
bridge.start();
const work = mkdtempSync(join(tmpdir(), 'edgephone-archive-'));

const fnv64 = (text) => {
  let h = 0xcbf29ce484222325n;
  for (const b of new TextEncoder().encode(text)) h = BigInt.asUintN(64, (h ^ BigInt(b)) * 0x100000001b3n);
  return h.toString();
};
const cname = (v) => ({ $type: 'CName', $storage: 'string', $value: v });
const resPath = (p, flags = 'Default') => ({ DepotPath: { $type: 'ResourcePath', $storage: 'string', $value: p }, Flags: flags });

try {
  // Each clip must be in its set: read the sets' animation names.
  for (const set of [SET_IN, SET_OUT]) {
    const json = JSON.parse((await bridge.call('cr2w.fileToJson', { file: join(archiveDir, set) })).json);
    const names = (json.Data.RootChunk.animations ?? []).map((a) => a.Data?.animation?.Data?.name?.$value).filter(Boolean);
    for (const c of CLIPS.filter((x) => x.set === set)) if (!names.includes(c.anim)) throw new Error(`${set} has no clip ${c.anim} (it has ${names.join(', ')})`);
    console.log(`${set}: ${names.join(', ')}`);
  }

  // The template, from the game.
  const templateFile = join(work, 'template.workspot');
  await bridge.call('archive.extract', { path: TEMPLATE, outFile: templateFile });
  const doc = JSON.parse((await bridge.call('cr2w.fileToJson', { file: templateFile })).json);
  const tree = doc.Data.RootChunk.workspotTree.Data;
  let next = Number(tree.idCounter);
  let handle = 200000;
  const entries = [];
  const sequences = CLIPS.map((c) => {
    const seq = ++next;
    const clip = ++next;
    entries.push({ name: c.anim, anim: c.anim, set: c.set, entry: seq, loop: c.loop !== false });
    return {
      HandleId: String(++handle),
      Data: {
        $type: 'workSequence', category: 'Any', disableAutoTransition: 0, flags: 0,
        id: { $type: 'workWorkEntryId', id: seq },
        idleAnim: cname(c.anim), loopInfinitely: c.loop === false ? 0 : 1, previousLoopInfinitely: 0,
        list: [{ HandleId: String(++handle), Data: { $type: 'workAnimClip', animName: cname(c.anim), blendOutTime: 0.5, flags: 2, id: { $type: 'workWorkEntryId', id: clip } } }],
      },
    };
  });
  const root = tree.rootEntry.Data;
  root.list = [...sequences, ...root.list.filter((e) => e.Data.$type === 'workFastExit')];
  tree.idCounter = next + 1;
  const sets = [SET_IN, SET_OUT];
  const setup = structuredClone(tree.finalAnimsets[0]);
  setup.rig = resPath(RIG, 'Soft');
  setup.animations.cinematics = sets.map((s) => ({ $type: 'animAnimSetupEntry', animSet: resPath(s), priority: 200, variableNames: [] }));
  setup.animations.gameplay = [];
  // The engine finds an animation setup by its hash: one of its own (REDnode's round 4 finding).
  setup.animations.hash = fnv64(`${RIG}|${sets.join('|')}`);
  setup.loadingHandles = sets.map((s) => resPath(s));
  tree.finalAnimsets = [setup];
  tree.customTransitionAnims = [];
  await bridge.call('cr2w.fromJson', { outFile: join(archiveDir, WORKSPOT), json: JSON.stringify(doc) });
  console.log(`${WORKSPOT}: ${entries.map((e) => `${e.name} (entry ${e.entry}${e.loop ? ', loops' : ''})`).join(', ')}`);

  // Packed into a folder of this run, then copied into the repo.
  const packedDir = join(work, 'packed');
  mkdirSync(packedDir);
  const packed = await bridge.call('project.pack', { dir: archiveDir, outDir: packedDir, modName: 'EDGEphone' });
  const archive = packed.archive ?? join(packedDir, readdirSync(packedDir).find((f) => f.endsWith('.archive')));
  const outDir = join(REPO, 'edgephone', 'archive');
  mkdirSync(outDir, { recursive: true });
  copyFileSync(archive, join(outDir, 'EDGEphone.archive'));
  writeFileSync(join(outDir, 'workspot.json'), `${JSON.stringify({
    _about: 'Written by tools/edgephone/build-archive.mjs with EDGEphone.archive: the workspot inside it and its entries, for EDGEphone (world.useWorkspot("player"), world.jumpWorkspot).',
    workspot: WORKSPOT,
    rig: RIG,
    entries,
  }, null, 2)}\n`);
  console.log(`edgephone/archive/EDGEphone.archive and workspot.json written (packed in ${packedDir})`);
} finally {
  await bridge.stopAndWait?.().catch(() => {});
  bridge.stop?.();
}
