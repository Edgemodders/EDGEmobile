# EDGE<span class="y">mobile</span> docs

EDGEmobile is a phone operating system for Cyberpunk 2077, built as a [REDnode](https://edgemodders.github.io/REDnode/) app. The same phone shows in the game, drawn over it by REDnode's overlay, and on your real phone, as a web app you open from a QR code and can install to your home screen. Its home screen shows the mobile apps you install, which other modders can write. The first will be **Chooms!**, Night City's social feed.

| Document | What it covers |
|---|---|
| [Design](design.html) | How EDGEmobile is built: the two screens, connecting a real phone (tunnel, QR code, pairing), the OS and its home screen, mobile apps, installing on the phone, the phases |
| [Mobile apps](mobile-apps.html) | For modders: writing a mobile app and its REDnode package, the `mobile` library, the rules an app lives under, and the sample app Night City Now |
| [Changelog](changelog.html) | What changed in each release |
| [REDnode docs](https://edgemodders.github.io/REDnode/) | The runtime EDGEmobile runs on |

## Roadmap status

As of 2026-12-26. Nothing is released yet. Each phase ends with a test by the user, in the game and on a real phone.

| Phase | Status |
|---|---|
| M0 Repo and design | Done 2026-10-29 |
| M1 Tunnel spike | Done 2026-10-29, tested on an Android phone |
| M2 Onboarding | Done 2026-10-29, tested on an Android phone |
| M3 The OS | Done 2026-10-30: passed in the game and on an Android phone, with EDGEphone as its own app |
| M4 Mobile apps | Built 2026-12-26: the home bar (swipe between apps), apps kept open, home screen pages, the rest of the `mobile` library, the sample app Night City Now and the [guide for modders](mobile-apps.html); the test in the game and on Android next |
| M5 Install on the phone | Built 2026-12-21: a full-size icon on Android, Scan the code on the icon, the iPhone hint; the test on Android next |
| M6 Chooms! | C1, the app with hand-written posts, done 2026-11-10: passed in the game and on an Android phone. C2, the game's story: the save's story read built 2026-11-16, passed in the game on 2026-11-21; the knowledge cards reviewed and tested the same day: C2 done 2026-11-21. C3 (people, corporations and gangs posting by themselves) planned 2026-11-25; its content reviewed and its code built the same day; Johnny Silverhand (comments only V sees) added 2026-11-29; the gangs' and corporations' logos read from the player's own game added 2026-12-02; the test in the game next |
| Docs | Planned, after M4: thorough wiki sections for EDGEmobile and EDGEphone (with quickstarts, coding examples and a tutorial), and the modders' guide |

EDGEmobile is not affiliated with CD Projekt RED or Cloudflare. Source code and issues: [github.com/Edgemodders/EDGEmobile](https://github.com/Edgemodders/EDGEmobile)
