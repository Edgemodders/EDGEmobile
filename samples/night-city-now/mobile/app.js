// Night City Now's page. Most of the `mobile` library is here once:
//   mobile.ready, mobile.call, mobile.on (a package's event, and 'visible'), mobile.canShare,
//   mobile.share, mobile.home.
// (mobile.dial, mobile.message and mobile.open are in the guide.)

const $ = (id) => document.getElementById(id);
const RAIN = { light: 'Light rain', heavy: 'Heavy rain' };
let place = null;

function draw(p) {
  place = p;
  if (!p?.inWorld) {
    $('district').textContent = 'No signal';
    $('time').textContent = '--:--';
    $('day').textContent = '';
    $('rain').textContent = '';
    $('note').textContent = 'Load a save: V is not in Night City yet.';
    $('share').hidden = true;
    return;
  }
  $('district').textContent = p.district ?? 'Night City';
  $('time').textContent = p.time;
  $('day').textContent = `Day ${p.day}`;
  $('rain').textContent = RAIN[p.rain] ?? 'Dry';
  $('note').textContent = '';
  // Sharing needs a real phone (not the phone in the game) whose browser shares pictures.
  $('share').hidden = !mobile.canShare;
}

async function refresh() {
  try {
    draw(await mobile.call('now'));
  } catch (err) {
    // The package is switched off in REDnode's Mod Manager, or the game is gone.
    $('note').textContent = err.message;
  }
}

// A postcard: the place and the time drawn on a canvas in the theme's colours, shared as a picture.
async function postcard() {
  const css = getComputedStyle(document.documentElement);
  const c = document.createElement('canvas');
  c.width = 1080;
  c.height = 1080;
  const g = c.getContext('2d');
  g.fillStyle = css.getPropertyValue('--bg-000').trim() || '#05070b';
  g.fillRect(0, 0, 1080, 1080);
  g.fillStyle = css.getPropertyValue('--red').trim() || '#ff2a52';
  g.font = '700 110px "Chakra Petch", sans-serif';
  g.fillText(String(place.district ?? 'Night City').toUpperCase(), 80, 520, 920);
  g.fillStyle = css.getPropertyValue('--yellow').trim() || '#fcee0a';
  g.font = '600 64px "Chakra Petch", sans-serif';
  g.fillText(`${place.time} · DAY ${place.day}`, 80, 640);
  g.fillStyle = css.getPropertyValue('--cyan').trim() || '#19f3ff';
  g.font = '500 36px "JetBrains Mono", monospace';
  g.fillText('GREETINGS FROM NIGHT CITY', 80, 200);
  const blob = await new Promise((r) => c.toBlob(r, 'image/png'));
  return new File([blob], 'night-city-now.png', { type: 'image/png' });
}

$('share').addEventListener('click', async () => {
  try {
    // Call share() straight from the tap: the phone allows a share only right after one.
    const shared = await mobile.share({ title: 'Night City Now', text: `${place.district}, ${place.time}`, files: [await postcard()] });
    $('note').textContent = shared ? 'Shared.' : '';
  } catch (err) {
    $('note').textContent = err.message;
  }
});
$('home').addEventListener('click', () => mobile.home());

mobile.ready.then(() => {
  refresh();
  mobile.call('looked').catch(() => {}); // the badge goes once the app is seen
  setInterval(refresh, 10000); // the clock moves on
});
// The package's news: V entered a new district.
mobile.on('moved', draw);
// The phone keeps a few apps open at once: shown again, the app reads the place afresh and the
// badge goes.
mobile.on('visible', (shown) => {
  if (!shown) return;
  refresh();
  mobile.call('looked').catch(() => {});
});
