// EDGEmobile's service, for EDGEphone (the phone in the game, a package of its own in this repo)
// and no one else: it gives EDGEphone the address of its screen, the shell from 127.0.0.1 with a
// local session. Runs in EDGEmobile's mod worker, so it shares mod.mjs's state.

import { service } from 'rednode';
import { RUN, handKeyReport, handReport, handState, handWant, screenUrl } from './mod.mjs';

function onlyEdgephone() {
  if (service.caller()?.id !== 'edgephone') throw new Error('Only EDGEphone may ask for the phone screen');
}

/**
 * This run of EDGEmobile's mod. It changes when the mod restarts; EDGEphone then asks for a new screen.
 * @readonly
 * @returns {string} The run's id.
 */
export function run() {
  onlyEdgephone();
  return RUN;
}

/**
 * The address of the phone's screen, with a session good through 127.0.0.1 only, for this run.
 * @returns {{ url: string, run: string }} The address, and the run it belongs to.
 */
export function screen() {
  onlyEdgephone();
  return { url: screenUrl(), run: RUN };
}

/**
 * The phone in the game (docs/design.md, "Phone clip"): on screen or in V's hand, the screen's
 * place on the phone, and what the player asked (out or away). Changes come as the event `hand`.
 * @readonly
 * @returns {{ mode: 'screen' | 'hand', face: { offset: number[], euler: number[], size: number[] }, want: 'out' | 'away', status: string }}
 */
export function hand() {
  onlyEdgephone();
  return handState();
}

/**
 * What EDGEphone did with the phone in V's hand, shown in EDGEmobile's window.
 * @param {string} status A line for the player.
 */
export function handStatus(status) {
  onlyEdgephone();
  handReport(status);
}

/**
 * Take the phone out or put it away (EDGEphone's key, or Esc on the phone's home screen), as the
 * window's buttons do. Nothing happens while the phone is on screen.
 * @param {'out' | 'away'} want What the player asked.
 * @returns {boolean} Whether it changed anything.
 */
export function handAsk(want) {
  onlyEdgephone();
  return handWant(want);
}

/**
 * EDGEphone's key for the phone, shown in EDGEmobile's window.
 * @param {{ key: string | null, problem: string | null }} info The key, or why there is none.
 */
export function handKey(info) {
  onlyEdgephone();
  handKeyReport(info ?? {});
}
