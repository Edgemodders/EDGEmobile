// Street Log's page: notes from the street, kept by its package on the PC.
const $ = (id) => document.getElementById(id);

function when(n) {
  const time = n.when ? `${n.when.time} · day ${n.when.day}` : 'before a save was loaded';
  return `${time} · from ${n.from === 'game' ? 'the game' : 'your phone'}`;
}

function draw(notes) {
  $('notes').replaceChildren(...notes.map((n) => {
    const li = document.createElement('li');
    const head = document.createElement('div');
    head.className = 'when';
    head.textContent = when(n);
    const text = document.createElement('div');
    text.className = 'text';
    text.textContent = n.text; // set as text, never as HTML
    li.append(head, text);
    return li;
  }));
  $('empty').hidden = notes.length > 0;
}

async function load() {
  try {
    draw(await mobile.call('list'));
    $('note').textContent = '';
    if (mobile.screen === 'game') mobile.call('looked').catch(() => {});
  } catch (err) {
    $('note').textContent = err.message; // the package is off, or the phone lost the game
  }
}

async function add() {
  const text = $('text').value.trim();
  if (!text) return;
  $('add').disabled = true;
  try {
    draw(await mobile.call('add', text));
    $('text').value = '';
    $('note').textContent = '';
  } catch (err) {
    $('note').textContent = err.message;
  } finally {
    $('add').disabled = false;
  }
}

$('add').addEventListener('click', add);
// Enter adds the note; Shift+Enter starts a new line.
$('text').addEventListener('keydown', (e) => {
  if (e.key === 'Enter' && !e.shiftKey) {
    e.preventDefault();
    add();
  }
});

mobile.ready.then(() => {
  $('screen').textContent = mobile.screen === 'game' ? 'in the game' : 'on your phone';
  load();
});
// The package's news: the list changed, on this screen or another.
mobile.on('notes', draw);
// The phone keeps a few apps open: shown again, read afresh.
mobile.on('visible', (shown) => {
  if (shown) load();
});
