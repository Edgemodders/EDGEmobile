// Builds the release zips for GitHub and Nexus Mods, laid out like the game folder so Vortex, a
// mod manager's download button or a player extracting by hand puts them in the same place.
// Nothing is compiled: the zips hold the packages as they are in the repo, with EDGEmobile's
// libraries installed fresh.
//
//   node tools/release/zip.mjs                  both zips
//   node tools/release/zip.mjs edgemobile       one of them: edgemobile or chooms
//   node tools/release/zip.mjs --draft          without the changelog checks, for a test build
//   node tools/release/zip.mjs sample --draft   the sample app Night City Now, for a test only
//
// Output, in release/ (not committed):
//   EDGEmobile-<version>.zip    red4ext/plugins/REDnode/apps/edgemobile/   the server, the OS, the Connect window
//                               red4ext/plugins/REDnode/apps/edgephone/    the phone in the game, bundled
//                               archive/pc/mod/EDGEphone.archive           V's phone clips and their workspot
//   Chooms-<version>.zip        red4ext/plugins/REDnode/apps/chooms/       Chooms!'s package
//                               red4ext/plugins/REDnode/mobile-apps/chooms/ Chooms!'s mobile app
// Each folder gets the repo's LICENSE as LICENSE.txt.
//
// EDGEphone keeps EDGEmobile's version. Chooms! has its own, in both its manifests. A release
// needs a section "## <version> (<date>)" in the zip's changelog and nothing under Unreleased.
import { spawnSync } from 'node:child_process';
import { cpSync, existsSync, mkdirSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { basename, dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const repo = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const args = process.argv.slice(2);
const draft = args.includes('--draft');
const json = (rel) => JSON.parse(readFileSync(join(repo, rel), 'utf8'));

const ZIPS = {
  edgemobile: {
    name: 'EDGEmobile',
    version: json('edgemobile/rednode-app.json').version,
    changelog: 'docs/changelog.md',
    same: ['edgemobile/package.json', 'edgephone/rednode-app.json'],
    parts: [
      { from: 'edgemobile', to: 'apps/edgemobile', manifest: 'rednode-app.json', npm: true },
      // edgephone/archive/: EDGEphone.archive (V's phone clips and their workspot, built by
      // tools/edgephone/build-archive.mjs) goes to the game's archive\pc\mod\, not into the app.
      { from: 'edgephone', to: 'apps/edgephone', manifest: 'rednode-app.json', archives: 'archive' },
    ],
  },
  chooms: {
    name: 'Chooms',
    version: json('chooms/rednode/rednode-app.json').version,
    changelog: 'docs/chooms/changelog.md',
    same: ['chooms/mobile/mobile-app.json'],
    parts: [
      { from: 'chooms/rednode', to: 'apps/chooms', manifest: 'rednode-app.json', content: true },
      { from: 'chooms/mobile', to: 'mobile-apps/chooms', manifest: 'mobile-app.json' },
    ],
  },
  // The sample app for modders (docs/mobile-apps.md): never released, built only when named and
  // only with --draft, for trying it in the game (through EDGEdeck's library).
  sample: {
    name: 'NightCityNow',
    version: json('samples/night-city-now/rednode/rednode-app.json').version,
    draftOnly: true,
    same: ['samples/night-city-now/mobile/mobile-app.json'],
    parts: [
      { from: 'samples/night-city-now/rednode', to: 'apps/night-city-now', manifest: 'rednode-app.json' },
      { from: 'samples/night-city-now/mobile', to: 'mobile-apps/night-city-now', manifest: 'mobile-app.json' },
    ],
  },
};

const asked = args.filter((a) => !a.startsWith('--'));
for (const id of asked) if (!ZIPS[id]) throw new Error(`No zip named ${id}: edgemobile, chooms or sample`);
for (const id of asked) if (ZIPS[id].draftOnly && !draft) throw new Error(`${ZIPS[id].name} is never released: build it with --draft`);
for (const id of asked.length ? asked : Object.keys(ZIPS).filter((k) => !ZIPS[k].draftOnly)) build(id, ZIPS[id]);

function build(id, z) {
  for (const rel of z.same) {
    const v = json(rel).version;
    if (v !== z.version) throw new Error(`${rel} says version ${v}; ${z.name} is ${z.version}. Keep them the same`);
  }
  for (const p of z.parts) {
    const m = json(`${p.from}/${p.manifest}`);
    if (p.manifest === 'rednode-app.json' && !m.requires?.rednode) throw new Error(`${p.from}/${p.manifest}: "requires" must name the REDnode it needs`);
    // Chooms! needs an EDGEmobile that exists.
    const needs = m.requires?.edgemobile?.match(/^>=\s*(\d+\.\d+\.\d+)$/)?.[1];
    if (needs && newer(needs, ZIPS.edgemobile.version)) throw new Error(`${p.from}/${p.manifest} needs EDGEmobile ${needs}, newer than ${ZIPS.edgemobile.version}`);
  }

  if (!draft) {
    const log = readFileSync(join(repo, z.changelog), 'utf8');
    if (!new RegExp(`^## ${z.version.replace(/\./g, '\\.')} \\(`, 'm').test(log)) {
      throw new Error(`${z.changelog} has no "## ${z.version} (<date>)" section. Rename Unreleased first, or pass --draft for a test build`);
    }
    const unreleased = log.match(/^## Unreleased\s*$([\s\S]*?)(?=^## |(?![\s\S]))/m);
    if (unreleased && unreleased[1].replace(/^###.*$/gm, '').trim()) {
      throw new Error(`${z.changelog} has changes under Unreleased. Raise ${z.name}'s version and rename Unreleased to "## <version> (<date>)", or pass --draft for a test build`);
    }
  }

  const out = join(repo, 'release');
  const stage = join(out, `stage-${id}`);
  const zip = join(out, `${z.name}-${z.version}${draft ? '-draft' : ''}.zip`);
  // A script never clears a folder it did not make (the owner's rule, 2026-12-26): the staging
  // folder carries this script's mark, and one without it is left alone.
  const MARK = '.made-by-zip.mjs';
  if (existsSync(stage)) {
    if (!existsSync(join(stage, MARK))) throw new Error(`${stage} exists but was not made by zip.mjs (no ${MARK}); refusing to clear it. Move it away first`);
    rmSync(stage, { recursive: true, force: true });
  }
  mkdirSync(stage, { recursive: true });
  writeFileSync(join(stage, MARK), 'Made by tools/release/zip.mjs; it clears this folder at its next run.\n');
  rmSync(zip, { force: true });

  for (const p of z.parts) {
    const to = join(stage, 'red4ext', 'plugins', 'REDnode', ...p.to.split('/'));
    // node_modules comes fresh from npm below, content/ from the dossiers; backups and editor
    // leftovers stay out.
    const local = join(repo, p.from, 'content');
    const archives = p.archives ? join(repo, p.from, p.archives) : null;
    cpSync(join(repo, p.from), to, { recursive: true, filter: (src) => src !== local && src !== archives && !/^(node_modules|.*\.bak|.*\.tmp)$/.test(basename(src)) });
    cpSync(join(repo, 'LICENSE'), join(to, 'LICENSE.txt'));
    // A part's .archive files go where the game loads them at its start.
    if (archives) {
      const mod = join(stage, 'archive', 'pc', 'mod');
      mkdirSync(mod, { recursive: true });
      for (const f of readdirSync(archives).filter((n) => n.endsWith('.archive'))) cpSync(join(archives, f), join(mod, f));
    }
    if (p.npm) {
      const npm = spawnSync('npm ci --omit=dev --ignore-scripts --no-audit --no-fund', { cwd: to, stdio: 'inherit', shell: true });
      if (npm.status !== 0) throw new Error(`npm ci failed in ${p.from}`);
    }
    // Chooms!'s bundled pictures and places, built from chooms/dossiers/ (tools/chooms/dossiers.mjs).
    if (p.content) {
      const built = spawnSync(process.execPath, [join(repo, 'tools', 'chooms', 'dossiers.mjs'), '--build', '--out', join(to, 'content')], { stdio: 'inherit' });
      if (built.status !== 0) throw new Error('Chooms!\'s dossiers have problems (above): fix them, then build again');
    }
  }

  // Windows' own tar writes zip files (-a picks the format from the name). Git's tar does not.
  const tar = join(process.env.SystemRoot ?? 'C:\\Windows', 'System32', 'tar.exe');
  const packed = spawnSync(tar, ['-a', '-c', '-f', zip, 'red4ext', ...(existsSync(join(stage, 'archive')) ? ['archive'] : [])], { cwd: stage, stdio: 'inherit' });
  if (packed.status !== 0) throw new Error('Zipping failed');

  const count = (dir) => readdirSync(dir, { withFileTypes: true }).reduce((n, e) => n + (e.isDirectory() ? count(join(dir, e.name)) : 1), 0);
  console.log(`${zip}: ${(statSync(zip).size / 1024).toFixed(0)} KB, ${count(stage)} files`);
  const needs = z.parts.map((p) => `${p.to}: ${Object.entries(json(`${p.from}/${p.manifest}`).requires ?? {}).map(([k, v]) => `${k} ${v}`).join(', ')}`);
  console.log(`${z.name} ${z.version}${draft ? ' (draft)' : ''}. Needs: ${needs.join('; ')}`);
}

function newer(a, b) {
  const [x, y] = [a, b].map((v) => v.split('.').map(Number));
  for (let i = 0; i < 3; i++) if (x[i] !== y[i]) return x[i] > y[i];
  return false;
}
