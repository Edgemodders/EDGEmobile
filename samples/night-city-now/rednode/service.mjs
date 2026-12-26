// Night City Now's service: the one function its mobile app reaches, through EDGEmobile's
// bridge. Runs in the package's mod worker, so it shares mod.mjs's state.

import { service } from 'rednode';
import { looked, now } from './mod.mjs';

/**
 * A call from the Night City Now app, passed on by EDGEmobile for a signed-in screen.
 * @param {object} request The app, the screen ('game' or 'phone'), the call's name and its arguments.
 * @returns {object} The answer for the app.
 */
export async function mobile(request) {
  // Only EDGEmobile may call, and only for this package's own app.
  if (service.caller()?.id !== 'edgemobile') throw new Error('Only EDGEmobile may call Night City Now');
  if (request?.app !== 'night-city-now') throw new Error('Only the Night City Now app may call it');
  switch (request.call) {
    case 'now':
      return now();
    case 'looked':
      looked();
      return true;
    default:
      throw new Error(`No such call: ${request.call}`);
  }
}
