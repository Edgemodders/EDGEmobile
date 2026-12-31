// Street Log's service: the one function its mobile app reaches, through EDGEmobile.
import { service } from 'rednode';
import { add, list, looked } from './mod.mjs';

export async function mobile(request) {
  // Only EDGEmobile may call, and only for this package's own app.
  if (service.caller()?.id !== 'edgemobile') throw new Error('Only EDGEmobile may call Street Log');
  if (request?.app !== 'street-log') throw new Error('Only the Street Log app may call it');
  switch (request.call) {
    case 'list':
      return list();
    case 'add': {
      // Arguments come from a page: check them.
      const text = request.args[0];
      if (typeof text !== 'string' || !text.trim()) throw new Error('Write something first.');
      return add(text.trim().slice(0, 280), request.screen);
    }
    case 'looked':
      looked();
      return true;
    default:
      throw new Error(`No such call: ${request.call}`);
  }
}
