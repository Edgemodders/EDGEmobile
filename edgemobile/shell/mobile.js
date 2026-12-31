// The `mobile` library, for EDGEmobile's mobile apps (docs/design.md, "C1 plan"). An app's page
// loads it with <script src="/mobile.js"></script>. The page runs in a sandboxed frame inside
// the shell, with an origin of its own and no network: everything goes through the shell, which
// passes calls to the app's own REDnode package on the PC.
//
//   await mobile.ready;                       // the screen and the theme are known
//   const feed = await mobile.call('feed');   // the package's answer
//   mobile.on('changed', (data) => ...);      // the package's events
//   mobile.screen;                            // 'game' (the phone in the game) or 'phone'
//   mobile.home();                            // back to the home screen
//   mobile.canShare;                          // true on a real phone that can share images
//   await mobile.share({ title, text, files }); // the phone's share sheet; call it on a tap.
//                                             // false if the player closed it
//   await mobile.dial('+1 555 0134');         // the phone's dialer, the number filled in;
//   await mobile.message('5550134', 'Hey');   // or its messages. A real phone only; on a tap
//   await mobile.open('chooms');              // another installed app, by its id
//   mobile.on('visible', (shown) => ...);     // the app shown again (true) or put behind (false):
//                                             // the phone keeps a few apps open at once
//
// The theme follows the shell: the page's <html data-theme> is kept current, and the 'theme'
// event fires when it changes. Images from the package arrive as { url }. The phone's own
// styles are at /theme/tokens.css, /theme/nc.css and /theme/themes.css, its fonts at
// /fonts/fonts.css. Esc goes home unless the page keeps it (preventDefault on its keydown).
// The modders' guide is docs/mobile-apps.md in EDGEmobile's repo.

(() => {
  const pending = new Map();
  const handlers = new Map();
  let nextId = 1;
  let ready;
  const readyPromise = new Promise((resolve) => (ready = resolve));
  const post = (msg) => window.parent.postMessage({ mobile: 1, ...msg }, '*');
  const fire = (event, data) => {
    for (const h of handlers.get(event) ?? []) {
      try {
        h(data);
      } catch (err) {
        console.error(err);
      }
    }
  };
  const setTheme = (theme) => {
    if (typeof theme !== 'string') return;
    mobile.theme = theme;
    document.documentElement.dataset.theme = theme;
  };

  const mobile = {
    /** 'game' or 'phone', once ready. */
    screen: null,
    /** The shell's theme: 'nightcity' or 'edgemodders'. */
    theme: null,
    /** Resolves once the shell has said which screen and theme. */
    ready: readyPromise,
    /** Calls the app's package. Resolves with its answer, rejects with its error. */
    call(name, ...args) {
      return new Promise((resolve, reject) => {
        const id = nextId++;
        pending.set(id, { resolve, reject });
        post({ op: 'call', id, call: name, args });
      });
    },
    /** Calls `handler(data)` for each event of this name. Returns a function that stops it. */
    on(event, handler) {
      if (!handlers.has(event)) handlers.set(event, new Set());
      handlers.get(event).add(handler);
      return () => handlers.get(event).delete(handler);
    },
    /** Back to the home screen. */
    home() {
      post({ op: 'home' });
    },
    /** Whether share() can work: a real phone whose browser shares images. Not in the game. */
    canShare: false,
    /**
     * Opens the phone's share sheet (TikTok, Instagram, messages...) with a title, text and up
     * to one image File. Call it from a tap: the phone allows a share only right after one.
     * Resolves true once shared, false if the player closed the sheet.
     */
    share({ title = '', text = '', files = [] } = {}) {
      return ask({ op: 'share', title: String(title), text: String(text), files: [...files] });
    },
    /**
     * Opens the phone's dialer with this number filled in; the player presses call. A real phone
     * only (it rejects in the game). Call it from a tap. Resolves true.
     */
    dial(number) {
      return ask({ op: 'dial', number: String(number) });
    },
    /** Opens the phone's messages to this number, with `text` written in; the player presses send. As dial. */
    message(number, text = '') {
      return ask({ op: 'message', number: String(number), text: String(text) });
    },
    /** Opens another installed app by its id (its folder's name). Rejects if there is none. */
    open(appId) {
      return ask({ op: 'open', app: String(appId) });
    },
  };
  function ask(msg) {
    return new Promise((resolve, reject) => {
      const id = nextId++;
      pending.set(id, { resolve, reject });
      post({ ...msg, id });
    });
  }

  // Esc goes home, unless the page kept it for itself (preventDefault in its own keydown, on
  // document or an element: this one on window runs before any later one of the page's on window).
  window.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && !e.defaultPrevented) post({ op: 'key', key: 'Escape' });
  });

  window.addEventListener('message', (e) => {
    if (e.source !== window.parent) return;
    const m = e.data;
    if (!m || m.mobile !== 1) return;
    if (m.op === 'init') {
      mobile.screen = m.screen;
      mobile.canShare = m.share === true;
      setTheme(m.theme);
      ready(mobile);
    } else if (m.op === 'theme') {
      setTheme(m.theme);
      fire('theme', m.theme);
    } else if (m.op === 'result') {
      const p = pending.get(m.id);
      if (!p) return;
      pending.delete(m.id);
      if (m.ok) p.resolve(m.value);
      else p.reject(new Error(m.error || 'The call failed.'));
    } else if (m.op === 'event') {
      fire(m.event, m.data);
    }
  });

  window.mobile = mobile;
  post({ op: 'hello' });
})();
