---
title: Mobile apps
---

# Mobile apps for EDGE<span class="y">mobile</span>

**EDGEmobile is not released yet.** This page describes what is built on its `main`, for review before the first release.

A mobile app is a web page that runs on EDGEmobile's phone: on the phone in the game (EDGEphone) and on the player's real phone. Behind it, if it needs the game, is an ordinary REDnode package on the player's PC. This guide is the reference for both halves. The sample app, **Night City Now**, uses most of it in about 150 lines; it is in the repo at [`samples/night-city-now/`](https://github.com/Edgemodders/EDGEmobile/tree/main/samples/night-city-now), and this page walks through it at the end.

## How an app is put together

| Part | Where it goes in the game folder | What it is |
|---|---|---|
| The app | `red4ext/plugins/REDnode/mobile-apps/<id>/` | `mobile-app.json`, an HTML page, its scripts, styles and icon |
| Its package (optional) | `red4ext/plugins/REDnode/apps/<package>/` | A REDnode package with a service file that answers the app |

The phone lists every folder in `mobile-apps/` that has a `mobile-app.json`. An app unpacked while the game runs shows at once, and goes when its folder is removed.

## The manifest: `mobile-app.json`

```json
{
  "id": "night-city-now",
  "name": "Night City Now",
  "version": "0.1.0",
  "author": "Edgemodders",
  "description": "Where V is, the time and the rain.",
  "entry": "index.html",
  "icon": "icon.svg",
  "package": "night-city-now",
  "requires": { "edgemobile": ">=0.2.0" }
}
```

| Field | Needed | What |
|---|---|---|
| `id` | Yes | The folder's name: lowercase letters, digits and `-`, up to 40 characters |
| `name` | Yes | Shown under the icon, up to 40 characters |
| `entry` | No | The page that opens, inside the folder. Default `index.html` |
| `icon` | No | A 64 × 64 picture inside the folder (SVG, PNG or WebP). The phone's icons have a cut top-right corner |
| `package` | No | The id of the REDnode package that answers the app. Without one, the app has no game behind it |
| `version`, `author`, `description` | No | Shown to players in later versions |
| `requires` | No | The EDGEmobile version the app needs |

## Where an app runs, and what it may do

Each app runs in a **sandboxed frame** inside the phone, with an origin of its own. These rules come with every app and cannot be turned off:

- It can load its own files, and the phone's styles and fonts. It can **fetch nothing**: no network, not even the PC. Everything goes through `/mobile.js`.
- It cannot read the phone's sign-in, its paired-phone key, other apps, or REDnode itself.
- Through the library it reaches exactly one thing on the PC: **its own package's `mobile(request)` function**. Never another package, never REDnode's `api`, its MCP server or files.
- On the real phone it reaches the PC through the player's private web address, which only phones the player paired can use (each needed the QR code's one-time key and the player's Allow at the PC).

## The `mobile` library

Load it first, from the phone:

```html
<script src="/mobile.js"></script>
```

| Call | What it does |
|---|---|
| `await mobile.ready` | Resolves once the phone has said which screen and theme |
| `mobile.screen` | `'game'` (the phone in the game) or `'phone'` (a real phone) |
| `mobile.theme` | `'nightcity'` or `'edgemodders'`; the page's `<html data-theme>` follows it |
| `await mobile.call(name, ...args)` | Calls the app's package (see below). Resolves with its answer, rejects with its error |
| `mobile.on(event, handler)` | A package event, `'theme'`, or `'visible'`. Returns a function that stops it |
| `mobile.home()` | Back to the home screen. The app stays open behind it |
| `await mobile.open(appId)` | Opens another installed app by its id. Only the app on the screen may |
| `mobile.canShare` | `true` on a real phone whose browser shares pictures |
| `await mobile.share({ title, text, files })` | The phone's share sheet, with up to one PNG, JPEG or WebP `File`. Call it from a tap. Resolves `false` if the player closed it |
| `await mobile.dial(number)` | The phone's dialer, the number filled in; the player presses call. A real phone only (it rejects in the game). Call it from a tap |
| `await mobile.message(number, text)` | The phone's messages, the text written in; the player presses send. As `dial` |

**Events.** `mobile.on('visible', (shown) => ...)`: the phone keeps up to three apps open, and an app put behind another is told `false`, then `true` when it is shown again. It keeps running meanwhile. Past three, the one used longest ago closes. `mobile.on('theme', (theme) => ...)` fires when the player changes the theme.

**Keys.** Esc goes home. A page that needs Esc for itself (to close its own dialog) calls `preventDefault()` in a `keydown` handler on `document` (or on an element), not on `window`: `/mobile.js` listens on `window` and loads first, so a handler of the app's own on `window` runs after it, too late. Esc reaches the phone window in the game (EDGEweb's runs of the M4 test, 2026-12-30).

**Looks.** Link the phone's own styles and fonts, and use their tokens (`--red`, `--cyan`, `--yellow`, `--ink`, `--ink-dim`, `--bg-000` to `--bg-300`, `--font-display`, `--font-mono`) so the app follows both themes:

```html
<link rel="stylesheet" href="/fonts/fonts.css">
<link rel="stylesheet" href="/theme/tokens.css">
<link rel="stylesheet" href="/theme/nc.css">
<link rel="stylesheet" href="/theme/themes.css">
```

`nc.css` has the design system's components: `nc-panel`, `nc-btn` (with `--primary`, `--secondary`, `--ghost`), `nc-eyebrow`, `nc-tag`, `nc-list`, `nc-toast` and more. Its buttons set their own `display`, so add `[hidden] { display: none !important; }` to your styles if you hide one with the `hidden` attribute.

## The package's side

The package names a service file in its `rednode-app.json` (`"service": "service.mjs"`). EDGEmobile calls that file's `mobile` function for each `mobile.call` from the app:

```js
import { service } from 'rednode';

export async function mobile(request) {
  // Only EDGEmobile may call, and only for this package's own app.
  if (service.caller()?.id !== 'edgemobile') throw new Error('Only EDGEmobile may call');
  if (request?.app !== 'night-city-now') throw new Error('Only its own app may call');
  // request.screen is 'game' or 'phone'; request.call the name; request.args the arguments.
  switch (request.call) {
    case 'now': return now();
    default: throw new Error(`No such call: ${request.call}`);
  }
}
```

| Rule | Why |
|---|---|
| Check `service.caller()` and `request.app` first | So only EDGEmobile, for your own app, gets an answer |
| Answer within 15 seconds | Longer, and the app's call fails |
| Answer with plain JSON | It travels to the phone |
| A picture is `{ $media: 'path' }`, a file in the package's own data folder | EDGEmobile swaps it for an address that works for an hour; no other file can be asked for |

**News for the app.** `service.emit('mobile', { event, data })` sends `data` to every screen that has the app open (shown, or kept open behind another), where `mobile.on(event, ...)` hears it. Add `screen: 'game'` or `'phone'` to send it to one kind of screen. The event `badge`, `{ count }`, puts a number on the app's icon; `0` takes it off.

**The game.** Ask the game for nothing while V is not in the world (`game.state().world` is false while the game starts, at the main menu and from the start of every load), and keep nothing from the world between calls: a load ends every game object held. A refusal saying V is not in the world yet is a load starting, not a failure.

## Night City Now, line by line

[`samples/night-city-now/`](https://github.com/Edgemodders/EDGEmobile/tree/main/samples/night-city-now) has both halves: `mobile/` is the app, `rednode/` its package.

| File | What it shows |
|---|---|
| `mobile/mobile-app.json` | The manifest, with its package |
| `mobile/index.html` | The phone's styles linked, `/mobile.js` loaded first |
| `mobile/app.js` | `mobile.ready`, then `mobile.call('now')` every 10 seconds; `mobile.on('moved')` for the package's news; `mobile.on('visible')` to read again when shown; a postcard drawn on a canvas in the theme's colours and shared with `mobile.share` from a tap, shown only when `mobile.canShare` |
| `rednode/rednode-app.json` | A package with no window: `main` and `service` only |
| `rednode/mod.mjs` | Follows the world flag; reads the game's time, the top district (in the player's language with `loc.text`) and the rain; every 5 seconds, a new district is news (`moved`) and one more on the badge |
| `rednode/service.mjs` | The `mobile` function: the caller checked, two calls answered (`now`, `looked`) |

To try it: copy `mobile/` to `red4ext/plugins/REDnode/mobile-apps/night-city-now/` and `rednode/` to `red4ext/plugins/REDnode/apps/night-city-now/`, start the game, and open Night City Now on the phone.

EDGEmobile's own checks run the sample with a stand-in REDnode (`node tests/run.mjs apps`): its answers, its badge, and its news reaching the app while another app is on the screen.
