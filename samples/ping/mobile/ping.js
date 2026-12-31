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
