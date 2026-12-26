// Tries the library's M4 calls in order and reports each answer to its package (the test's
// stand-in), since the test cannot read into this sandboxed frame. Last, it opens Night City Now.
const report = (what, value) => mobile.call('report', what, value).catch(() => {});
const settle = (p) => p.then((v) => ({ ok: true, v }), (e) => ({ ok: false, e: e.message }));

mobile.on('visible', (shown) => report('visible', shown));

mobile.ready.then(async () => {
  await report('screen', mobile.screen);
  await report('dial', await settle(mobile.dial('+1 555 0134')));
  await report('message', await settle(mobile.message('5550134', 'Hey')));
  await report('open-nothing', await settle(mobile.open('no-such-app')));
  await report('open', await settle(mobile.open('night-city-now')));
});
