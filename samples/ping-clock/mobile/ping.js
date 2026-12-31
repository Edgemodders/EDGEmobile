const out = document.getElementById('out');
document.getElementById('ping').addEventListener('click', async () => {
  try {
    const answer = await mobile.call('ping', 'hello from the app');
    out.textContent = `${answer.reply}, on the ${answer.screen} screen`;
  } catch (err) {
    out.textContent = err.message;
  }
});
document.getElementById('home').addEventListener('click', () => mobile.home());

function showClock(c) {
  document.getElementById('clock').textContent = c.inWorld ? `${c.time}, day ${c.day}` : 'Load a save';
}
mobile.ready.then(async () => showClock(await mobile.call('clock')));
mobile.on('clock', showClock);
