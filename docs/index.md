# EDGE<span class="y">mobile</span> docs

EDGEmobile is a phone operating system for Cyberpunk 2077, built as a [REDnode](https://edgemodders.github.io/REDnode/) app. The same phone shows in the game, drawn over it by REDnode's overlay, and on your real phone, as a web app you open from a QR code and can install to your home screen. Its home screen shows the mobile apps you install, which other modders can write. The first will be **Chooms!**, Night City's social feed.

| Document | What it covers |
|---|---|
| [Design](design.html) | How EDGEmobile is built: the two screens, connecting a real phone (tunnel, QR code, pairing), the OS and its home screen, mobile apps, installing on the phone, the phases |
| [Mobile apps](mobile-apps.html) | For modders: writing a mobile app and its REDnode package, the `mobile` library, the rules an app lives under, and the sample app Night City Now |
| [Changelog](changelog.html) | What changed in each release |
| [REDnode docs](https://edgemodders.github.io/REDnode/) | The runtime EDGEmobile runs on |

## Roadmap status

As of 2027-01-01. Nothing is released yet. Each phase ends with a test by the user, in the game and on a real phone.

| Phase | Status |
|---|---|
| M0 Repo and design | Done 2026-10-29 |
| M1 Tunnel spike | Done 2026-10-29, tested on an Android phone |
| M2 Onboarding | Done 2026-10-29, tested on an Android phone |
| M3 The OS | Done 2026-10-30: passed in the game and on an Android phone, with EDGEphone as its own app |
| M4 Mobile apps | Built 2026-12-26: the home bar (swipe between apps), apps kept open, home screen pages, the rest of the `mobile` library, the sample app Night City Now and the [guide for modders](mobile-apps.html). Steps 1 to 7 of its test passed in the game (2026-12-29 and 30); one look and the steps on the phone are next |
| M5 Install on the phone | Built 2026-12-21: a full-size icon on Android, Scan the code on the icon, the iPhone hint; the test on Android next |
| The phone in V's hand | V's own clip of taking out a phone, with EDGEphone's screen drawn on it: built 2026-12-26, passed in the game on 2026-12-29. A key (F6) and taps on the screen in V's hand built 2026-12-30 (0.2.1 and 0.2.2): passed in the game by script but for one look and the key on screen, which are next |
| M6 Chooms! | C1, the app with hand-written posts, done 2026-11-10. C2, the game's story, done 2026-11-21. C3, people, corporations and gangs posting by themselves (with Johnny Silverhand's comments and the logos read from the player's own game), done 2026-12-31: all 19 steps passed in the game. C4 (images) and C5 (DMs) are next. Chooms! is released later, on GitHub only |
| Docs | EDGEmobile's and EDGEphone's wiki sections written 2026-12-31 (with quickstarts, coding examples, a tutorial and tested sample apps), the shared wiki pages 2027-01-01, each marked not released; the [guide for modders](mobile-apps.html) with M4. Chooms!'s pages come with its release |
| Release | EDGEmobile and EDGEphone first, once their tests above pass, the Nexus page is up and the user says go |

EDGEmobile is not affiliated with CD Projekt RED or Cloudflare. Source code and issues: [github.com/Edgemodders/EDGEmobile](https://github.com/Edgemodders/EDGEmobile)
