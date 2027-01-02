// Chooms!'s photos (docs/design.md, "C4 plan"): a person's portrait, body image and place image,
// with the post's scene line, sent to an image model that edits, and the picture it returns.
// Three models, the Image model setting picks one; each uses the player's own key from REDnode's
// shared keys (secrets.shared, permissions keys:gemini and keys:openai), passed in by mod.mjs.
//
// The requests follow the providers' docs as read on 2027-01-02. Unverified until the comparison
// runs with real keys (tools/chooms/compare-images.mjs): the exact answers' shapes, and the prices.
// The cost of a picture is worked out from the token counts the answer reports, at PRICES.
//
// The addresses can be changed for the offline tests only (CHOOMS_GEMINI_URL, CHOOMS_OPENAI_URL),
// which answer with a stand-in; the keys never go anywhere else.

import { readFileSync } from 'node:fs';
import { extname } from 'node:path';

const GEMINI = process.env.CHOOMS_GEMINI_URL || 'https://generativelanguage.googleapis.com';
const OPENAI = process.env.CHOOMS_OPENAI_URL || 'https://api.openai.com';

// US dollars per million tokens, read 2027-01-02: Nano Banana 3 from Google Cloud's pricing page
// ($1.50 input; a 1K image's 1120 tokens at $0.034), Nano Banana Pro from the Gemini API's ($2 input,
// a 1K image's 1120 tokens at $0.134), GPT Image 2.6 from OpenAI's ($8 image input, $30 image output;
// the prompt's text tokens are counted at the image rate, so a cost is never under the real one).
export const MODELS = {
  nb3: { name: 'Nano Banana 3', provider: 'gemini', key: 'gemini', model: 'gemini-nano-banana-3', price: { input: 1.5, output: 30.36 } },
  nbpro: { name: 'Nano Banana Pro', provider: 'gemini', key: 'gemini', model: 'gemini-3-pro-image', price: { input: 2, output: 119.65 } },
  gpt: { name: 'GPT Image 2.6', provider: 'openai', key: 'openai', model: 'gpt-image-2.6-sunburst', price: { input: 8, output: 30 } },
};
export const DEFAULT_MODEL = 'nb3';
export const TIMEOUT_MS = 90000;

const MIME = { '.webp': 'image/webp', '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg' };
const EXT = { 'image/webp': 'webp', 'image/png': 'png', 'image/jpeg': 'jpg' };

/** A picture could not be made: `why` is for the player, never holding a key. */
export class PictureError extends Error {
  constructor(why) {
    super(why);
    this.why = why;
  }
}

const RULES = 'A photo for a post on a social feed in Cyberpunk 2077\'s Night City, 2077. Realistic, like a photo taken in the game\'s photo mode. No text, captions, logos, borders or watermarks.';

/**
 * The prompt and the images, in order, for a photo of `name`. kind: selfie, activity or face.
 * images: { portrait, body, place } as files; only those the kind uses are sent.
 */
export function promptFor({ kind, name, scene, description, activity }) {
  const line = String(scene ?? '').trim();
  if (kind === 'face') {
    return `The image is ${name}'s face, as it shows on a Delamain cab's screen. Change its expression, colours and glow: ${line}. The same face in the same screen style: no body, no place, no text.`;
  }
  if (kind === 'activity') {
    return `${RULES} The first image is ${name}'s face and the second their whole body, build and clothes: keep both exactly, the same person. The third image is the place: ${description}. ${name} ${activity} there. ${line}`;
  }
  return `${RULES} The first image is ${name}'s face: keep it exactly, the same person. The second image is the place: ${description}. A selfie: ${name} up close, the place behind them. ${line}`;
}

export function imagesFor(kind, { portrait, body, place }) {
  if (kind === 'face') return [portrait];
  if (kind === 'activity') return [portrait, body, place];
  return [portrait, place];
}

function readImage(file) {
  const mime = MIME[extname(file).toLowerCase()];
  if (!mime) throw new PictureError(`${file.split(/[\\/]/).pop()} is not a PNG, JPEG or WebP image`);
  let data;
  try {
    data = readFileSync(file);
  } catch {
    throw new PictureError('one of their images is missing: set it again in the settings window');
  }
  return { mime, data };
}

const cost = (m, input, output) => ((Number(input) || 0) * m.price.input + (Number(output) || 0) * m.price.output) / 1e6;

async function send(url, init, who) {
  let res;
  try {
    res = await fetch(url, { ...init, signal: AbortSignal.timeout(TIMEOUT_MS) });
  } catch (err) {
    throw new PictureError(err?.name === 'TimeoutError' ? `${who} did not answer in ${TIMEOUT_MS / 1000} s` : `${who} could not be reached`);
  }
  let body = null;
  try {
    body = await res.json();
  } catch {
    // not JSON
  }
  if (!res.ok) {
    const msg = String(body?.error?.message ?? `HTTP ${res.status}`).replace(/\s+/g, ' ').slice(0, 200);
    if (res.status === 401 || res.status === 403) throw new PictureError(`${who} refused the key: ${msg}`);
    if (res.status === 429) throw new PictureError(`${who} says too many requests, or the key's account is out of credit: ${msg}`);
    throw new PictureError(`${who} refused the picture: ${msg}`);
  }
  return body ?? {};
}

async function gemini(m, key, prompt, images) {
  const parts = [{ text: prompt }, ...images.map((i) => ({ inline_data: { mime_type: i.mime, data: i.data.toString('base64') } }))];
  const body = await send(`${GEMINI}/v1beta/models/${m.model}:generateContent`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', 'x-goog-api-key': key },
    body: JSON.stringify({ contents: [{ role: 'user', parts }], generationConfig: { responseModalities: ['IMAGE'], imageConfig: { aspectRatio: '1:1', imageSize: '1K' } } }),
  }, 'Google');
  const block = body.promptFeedback?.blockReason;
  if (block) throw new PictureError(`Google refused the picture: ${block}`);
  const out = (body.candidates?.[0]?.content?.parts ?? []).find((p) => p.inlineData?.data || p.inline_data?.data);
  const d = out?.inlineData ?? out?.inline_data;
  if (!d) throw new PictureError(`Google gave no picture${body.candidates?.[0]?.finishReason ? ` (${body.candidates[0].finishReason})` : ''}`);
  const u = body.usageMetadata ?? {};
  return { data: Buffer.from(d.data, 'base64'), mime: d.mimeType ?? d.mime_type ?? 'image/png', cost: cost(m, u.promptTokenCount, u.candidatesTokenCount) };
}

async function openai(m, key, prompt, images) {
  const form = new FormData();
  form.append('model', m.model);
  form.append('prompt', prompt);
  form.append('size', '1024x1024');
  form.append('n', '1');
  images.forEach((i, n) => form.append('image[]', new Blob([i.data], { type: i.mime }), `image${n}.${EXT[i.mime]}`));
  const body = await send(`${OPENAI}/v1/images/edits`, { method: 'POST', headers: { authorization: `Bearer ${key}` }, body: form }, 'OpenAI');
  const b64 = body.data?.[0]?.b64_json;
  if (!b64) throw new PictureError('OpenAI gave no picture');
  const u = body.usage ?? {};
  const fmt = String(body.output_format ?? 'png');
  return { data: Buffer.from(b64, 'base64'), mime: `image/${fmt === 'jpg' ? 'jpeg' : fmt}`, cost: cost(m, u.input_tokens, u.output_tokens) };
}

/**
 * Makes one picture. model: a MODELS key; key: the player's key for it; files: { portrait, body,
 * place } as full paths. Returns { data, ext, cost }, or throws a PictureError.
 */
export async function makePicture({ model, key, kind, name, scene, description, activity, files }) {
  const m = MODELS[model] ?? MODELS[DEFAULT_MODEL];
  if (!key) throw new PictureError(`no ${m.key === 'gemini' ? 'Google Gemini' : 'OpenAI'} key for ${m.name}, or Chooms! may not read it yet: press Set the key in Chooms!'s settings window`);
  const list = imagesFor(kind, files);
  if (list.some((f) => !f)) throw new PictureError('one of their images is not set');
  const images = list.map(readImage);
  const prompt = promptFor({ kind, name, scene, description, activity });
  const out = await (m.provider === 'gemini' ? gemini : openai)(m, key, prompt, images);
  const ext = EXT[out.mime];
  if (!ext || !out.data.length) throw new PictureError(`${m.name} gave a picture in a form Chooms! cannot show (${out.mime})`);
  return { data: out.data, ext, cost: out.cost, model: m.name };
}
