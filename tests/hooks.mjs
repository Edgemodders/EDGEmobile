// `rednode` for each package: the stand-in, with the package's id from the importer's folder.
// A sample's package (samples/<name>/rednode/, or deeper, as samples/street-log-steps/step-04/rednode/)
// is the id in its rednode-app.json, so a sample whose folder is not named for its package works too.
import { readFileSync } from 'node:fs';

const stub = new URL('./rednode-stub.mjs', import.meta.url).href;
const sampleIds = new Map();
function sampleId(dir, name) {
  if (!sampleIds.has(dir)) {
    let id = name;
    try {
      id = JSON.parse(readFileSync(new URL(`${dir}/rednode-app.json`), 'utf8')).id ?? name;
    } catch {
      // no manifest: the folder's name
    }
    sampleIds.set(dir, id);
  }
  return sampleIds.get(dir);
}
export async function resolve(specifier, context, next) {
  if (specifier === 'rednode') {
    const from = (context.parentURL ?? '').replace(/\\/g, '/');
    const sample = from.match(/^(.*\/samples\/(?:[a-z0-9-]+\/)*?([a-z0-9-]+)\/rednode)\//);
    const pkg = sample ? sampleId(sample[1], sample[2]) : /\/chooms\/rednode\//.test(from) ? 'chooms' : /\/edgephone\//.test(from) ? 'edgephone' : 'edgemobile';
    return { url: `${stub}?pkg=${pkg}`, shortCircuit: true };
  }
  return next(specifier, context);
}
