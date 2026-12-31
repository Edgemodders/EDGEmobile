mobile.ready.then(() => {
  document.getElementById('where').textContent =
    mobile.screen === 'game' ? 'You are on the phone in the game.' : 'You are on your real phone.';
});
document.getElementById('home').addEventListener('click', () => mobile.home());
