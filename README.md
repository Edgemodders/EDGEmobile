<p align="center">
  <img src="docs/assets/brand/banner.png" alt="EDGEmobile: the EDGEmodders phone OS for Cyberpunk 2077. A phone for Night City, in the game and in your hand. Runs in REDnode, on two screens: the game and your phone, MIT." width="100%">
</p>

<p align="center">
  <a href="https://edgemodders.github.io/EDGEmobile/"><img src="docs/assets/brand/badges/docs.svg" alt="docs: read the docs"></a>
  <img src="docs/assets/brand/badges/status.svg" alt="status: M4 and M5 built, tests pending">
  <img src="docs/assets/brand/badges/game.svg" alt="game: Cyberpunk 2077">
  <a href="https://github.com/Edgemodders/REDnode"><img src="docs/assets/brand/badges/rednode.svg" alt="runs in: REDnode"></a>
  <a href="LICENSE"><img src="docs/assets/brand/badges/license.svg" alt="license: MIT"></a>
</p>

A phone for Night City. EDGEmobile is a phone operating system for Cyberpunk 2077, built as a [REDnode](https://github.com/Edgemodders/REDnode) app. The same phone shows in two places:

- **In the game**, drawn over it by REDnode's overlay, and on the HUD while you play.
- **On your real phone**, as a web app you open by scanning a QR code in the game, and can install to your home screen.

Its home screen shows the mobile apps you install. Other modders can write them. The first will be **Chooms!**, Night City's social feed.

**[Docs](https://edgemodders.github.io/EDGEmobile/)** &middot; [Design](docs/design.md) &middot; [Changelog](docs/changelog.md) &middot; [REDnode](https://github.com/Edgemodders/REDnode)

> [!NOTE]
> **Status: M4 and M5 built, tests pending, not released yet.** The tunnel, pairing a phone by QR code and the phone's OS work: they passed in the game and on an Android phone (M1 to M3, 2026-10-29 and 10-30; iPhones unverified). EDGEmobile and EDGEphone are released first, and Chooms! later, on GitHub only (decided 2026-12-18). M5, installing the app on the phone, was finished on 2026-12-21 (a full-size icon on Android, **Scan the code** when you hold the icon, the iPhone hint) and waits for its test on Android. M4, mobile apps for modders, was built on 2026-12-26 (EDGEmobile and EDGEphone 0.2.0): swiping between apps along the bar at the bottom, apps kept open as you left them, home screen pages, the rest of the `mobile` library, the sample app Night City Now and a [guide for modders](https://edgemodders.github.io/EDGEmobile/mobile-apps.html); its test in the game and on Android is next. V taking the phone out, with EDGEphone's screen drawn on the phone in V's hand, was built on 2026-12-26 on the owner's own animations, and its test passed in the game on 2026-12-29. A key (F6, changed in REDnode's Mod Manager) to take it out, and taps on its screen in V's hand with nothing else of REDnode's in view (REDnode 0.107.4's immersive mode), were built on 2026-12-30 and 31 (EDGEmobile and EDGEphone 0.2.2); most of their test has passed in the game, with two steps left. Then the docs and the release. Being built beside it: **Chooms!**, the first mobile app. Its first version (C1, with hand-written posts) passed in the game and on an Android phone on 2026-11-10. C2, the game's story, is done (2026-11-21): Chooms! reads the loaded save's journal for who V has met and how far the story has come, and knows what each person knows at each point of the story. C3, people, corporations and gangs posting by themselves through REDagent, was built on 2026-11-25 (Chooms! 0.2.0, needing REDnode 0.73.1 and REDagent 0.4.6): they post about what V has done, answer V's posts, follow V and send Choom Requests, and gangs remember fights with V, within a daily spending cap. Johnny Silverhand was added on 2026-11-29: once the story puts him in V's head, he comments where only V sees it, and never posts. On 2026-12-02 the gangs and corporations got their logos, read once from your own game through REDbridge (Biotechnica, Petrochem, Kang Tao and the Scavengers have drawn marks). Its test passed in the game on 2026-12-31: C3 is done. The plan and its phases, M1 to M6, are in [docs/design.md](docs/design.md).

## How your phone connects

1. In the game, open EDGEmobile's **Connect a phone**. EDGEmobile starts a free Cloudflare tunnel for you: no Cloudflare account, nothing to type.
2. Scan the QR code with your phone. Your phone shows a pairing code.
3. Check the game shows the same code, and press **Allow**.
4. Your phone shows EDGEmobile's home screen.

The tunnel gives your PC a private web address, and it is locked two ways. A phone gets in only if it scanned the QR code, whose one-time key works once and expires in a minute, **and** you pressed Allow in the game. Anyone else who reaches the address is refused. You can disconnect a phone at any time, and the address closes with the game.

## Repo layout

| Folder | What |
|---|---|
| `edgemobile/` | The EDGEmobile REDnode package: the Node mod (`mod.mjs`), its service for EDGEphone (`service.mjs`), the window for connecting a phone (`connect/`), the OS shell, its themes and fonts and the `mobile` library for apps (`shell/`), the mobile apps and their bridge (`server/apps.mjs`, `server/bridge.mjs`) |
| `edgephone/` | The EDGEphone REDnode package: the phone in the game, with the OS from EDGEmobile inside |
| `chooms/` | **Chooms!**, Night City's social feed, the first mobile app: its REDnode package (`chooms/rednode/`: the feed for each playthrough, the save's story read from the journal, the knowledge cards, the posting through REDagent, the settings window), the mobile app itself (`chooms/mobile/`), and the dossiers of the pictures and places it ships for each person (`chooms/dossiers/`). Released on its own |
| `tests/` | The checks outside the game: `node tests/all.mjs` ([tests/README.md](tests/README.md)) |
| `docs/` | The docs site, published at https://edgemodders.github.io/EDGEmobile/ |
| `samples/` | **Night City Now**, the sample mobile app for modders, with its REDnode package; the [guide](https://edgemodders.github.io/EDGEmobile/mobile-apps.html) walks through it. Not in the player zip |
| `tools/` | `release/zip.mjs` builds the zips (`sample --draft` for Night City Now). `deploy.ps1` is retired: scripts no longer write into the game folder. `chooms/dossiers.mjs` checks Chooms!'s dossiers (`chooms/dossiers/`, the pictures and places it ships) and builds them into its package; `chooms/export-content.mjs` copies the ones set in its window in the game into the dossiers. `brand/render.ps1` renders the banner, icon and badges |

## Install (developers)

There is nothing to compile: the packages are plain JavaScript, HTML and CSS that REDnode runs as they are.

1. Install [REDnode](https://github.com/Edgemodders/REDnode) in the game.
2. Build zips laid out like the game folder: `node tools/release/zip.mjs --draft` (EDGEmobile with EDGEphone, and Chooms!), and `node tools/release/zip.mjs sample --draft` for Night City Now. They land in `release/`; the first time needs Node.js's `npm` for EDGEmobile's two libraries. The **Release zip** workflow in GitHub's Actions tab makes the same zips as its run's artifact.
3. Add the zips to your mod manager (EDGEdeck's library, or Vortex) and deploy them, or extract them into the game folder by hand.

| You need | Why |
|---|---|
| Cyberpunk 2077 on PC with REDnode | EDGEmobile is a REDnode package |
| A phone with a camera and a browser | To scan the QR code and run the phone app. Optional: the phone also shows in the game |
| For Chooms!: REDnode 0.73.1, REDagent 0.4.6 and an Anthropic key | People post by themselves through REDagent, with your key; each post costs a little, within a daily cap ($2 unless you change it). Chooms! needs REDnode 0.73.1 to load; without REDagent or a key it still shows the feed and your own posts, and its Posting tab says why no one else posts |
| Optional, for Chooms!: [REDbridge](https://github.com/Edgemodders/REDbridge) | The gangs' and corporations' logos, read once from your own game (nothing from the game comes with Chooms!). REDnode's Mod Manager gets it with **Get REDbridge**. Without it, their initials show |

Not affiliated with CD Projekt RED or Cloudflare.
