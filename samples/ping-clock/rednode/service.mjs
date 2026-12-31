import { service } from 'rednode';
import { clock } from './mod.mjs';

let count = 0;

export async function mobile(request) {
  // Only EDGEmobile may call, and only for this package's own app.
  if (service.caller()?.id !== 'edgemobile') throw new Error('Only EDGEmobile may call Ping');
  if (request?.app !== 'ping') throw new Error('Only the Ping app may call it');
  switch (request.call) {
    case 'ping':
      count += 1;
      return { reply: `Pong number ${count}`, screen: request.screen, said: String(request.args[0] ?? '') };
    case 'clock':
      return clock();
    default:
      throw new Error(`No such call: ${request.call}`);
  }
}
