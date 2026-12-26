// Night City Now's package: the REDnode side of the sample mobile app (EDGEmobile's
// docs/mobile-apps.md walks through it). It reads where V is, the game's time and the rain for
// the app, and counts the districts V has entered since the app was last looked at: that count
// is the badge on the app's icon.
//
// The rules a package lives by, which this one follows:
// - Ask the game for nothing while V is not in the world (game.state().world is false while the
//   game starts, at the main menu and from the start of every load).
// - Keep nothing from the world between calls: a load ends every game object held.
// - Answer the app only through service.mjs's `mobile(request)`; send it news with
//   service.emit('mobile', { event, data }).

import { api, game, loc, service } from 'rednode';

let inWorld = false;
const onState = (s) => (inWorld = !!(s?.connected && s?.world));
game.onState(onState);
game.state().then(onState).catch(() => {});

const RAIN = { LightRain: 'light', HeavyRain: 'heavy', 1: 'light', 2: 'heavy' };
const seen = new Set(); // the districts V entered since the app was last looked at
let lastDistrict = null;

/** Where V is now: { inWorld, district, time, day, rain }. */
export async function now() {
  if (!inWorld) return { inWorld: false };
  try {
    const time = await api.GameInstance.GetTimeSystem(game.instance);
    const seconds = (await time.GetGameTime()).seconds;
    const container = await api.GameInstance.GetScriptableSystemsContainer(game.instance);
    const prevention = await container.Get('PreventionSystem');
    const current = await prevention.GetCurrentDistrict();
    let record = current ? await current.GetDistrictRecord() : null;
    // A sub-district (Little China) has a parent (Watson): name the top one.
    for (let i = 0; record && i < 4; i++) {
      const parent = await record.ParentDistrict();
      if (!parent) break;
      record = parent;
    }
    const weather = await api.GameInstance.GetWeatherSystem(game.instance);
    const rain = await weather.GetRainIntensityType();
    const hh = String(Math.floor((seconds % 86400) / 3600)).padStart(2, '0');
    const mm = String(Math.floor((seconds % 3600) / 60)).padStart(2, '0');
    return {
      inWorld: true,
      district: record ? await districtName(record) : null,
      time: `${hh}:${mm}`,
      day: Math.floor(seconds / 86400) + 1,
      rain: RAIN[rain?.value ?? rain?.name ?? rain] ?? null,
    };
  } catch (err) {
    // A load that started between two calls: V is not in the world any more.
    if (/not in the world yet/i.test(err?.message ?? '')) return { inWorld: false };
    throw err;
  }
}

/** The district's name in the player's language, else its record's name ("CityCenter": "City Center"). */
async function districtName(record) {
  const key = await record.LocalizedName();
  if (typeof key === 'string' && key.startsWith('LocKey#')) {
    const text = await loc.text(key).catch(() => null);
    if (typeof text === 'string' && text) return text;
  }
  const name = await record.EnumName();
  return typeof name === 'string' && name ? name.replace(/([a-z])([A-Z])/g, '$1 $2') : null;
}

/** The app was looked at: the badge goes. */
export function looked() {
  seen.clear();
  service.emit('mobile', { event: 'badge', data: { count: 0 } });
}

// Every few seconds: a new district is news for the app (shown or kept open behind another),
// and one more on the badge.
const timer = setInterval(async () => {
  const place = await now().catch(() => null);
  if (!place?.inWorld || !place.district || place.district === lastDistrict) return;
  const first = lastDistrict === null;
  lastDistrict = place.district;
  service.emit('mobile', { event: 'moved', data: place });
  if (first) return; // where V was when the package started is not news
  seen.add(place.district);
  service.emit('mobile', { event: 'badge', data: { count: seen.size } });
}, 5000);
timer.unref?.();
