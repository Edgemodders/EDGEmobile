# Changelog

What changed in each EDGEmobile release, for players. Each release takes its notes from its section here: the GitHub release, and the version's changelog on the Nexus Mods page from the section's short Nexus summary.

How to keep it (the Edgemodders convention):

- With each change a player would notice, add a line under **Unreleased**, in its group: **New**, **Changed**, **Fixed** or **Other**. One change per line.
- Before a release, rename **Unreleased** to `## <version> (<date>)` and start a new empty **Unreleased** above it.
- With the rename, write the section's **Nexus summary** under its heading: an HTML comment that starts `<!-- nexus` and ends `-->`, with one short plain line per change a player would notice, each starting `New:`, `Changed:`, `Fixed:`, `Removed:`, `Other:` or `Needs:`, at most 120 characters and 12 lines, no markdown. Nexus shows each line as one entry in a small text field and cannot edit a changelog once posted, so write them for a player skimming. The comment hides it on GitHub and the docs site; the release workflow posts it with a "Full changelog" link and stops if it is missing or breaks a rule (EDGErepo's README, "Nexus changelogs"). `node tools/release/notes.mjs <version> --nexus` prints it, or says what is wrong.
- Links are full URLs, since the same text goes to GitHub.

## Unreleased

### New

- Mobile apps on the phone's home screen, with their badges: an app opens full screen, and the bar at the bottom goes home. Each app runs walled off from the phone's sign-in and from other apps, and reaches only its own part on your PC. Apps go in `red4ext/plugins/REDnode/mobile-apps/`, and one unpacked while the game runs shows at once.
- EDGEphone, the phone in the game, is its own app: pin it to the HUD on its own. Connecting a phone stays in EDGEmobile's window.
- District names on the phone are in the game's language.
- Mobile apps can open your phone's share sheet (`mobile.share`), on a real phone only, to post to the apps you have installed.
- The phone in V's hand: in EDGEmobile's window, choose **In V's hand**, and V takes out a phone with EDGEphone's screen on it, and puts it away again. A key (F6, changed in the Mod Manager) takes it out and puts it away; with the phone out, a cursor lets you tap its screen (allow EDGEphone's solo mode in the Mod Manager), and Esc on its home screen puts it away. EDGEphone needs REDnode 0.105.1 or later.
- Switching between apps: swipe sideways along the bar at the bottom of an app for the next or previous one, or drag it with the mouse in the game; tap the bar or swipe up for home. Apps stay open as you left them (up to three), and Esc goes home.
- More apps than fit go on further pages of the home screen, swiped sideways, with page dots.
- For modders: mobile apps can open the phone's dialer and messages with a number filled in (on a real phone only), open another app, and hear when they are shown again. The sample app **Night City Now** and a guide for writing mobile apps are on EDGEmobile's docs site.
- The installed app on your phone: a full-size icon on Android, and **Scan the code** when you hold its icon, for after the game starts again. **Not now** on the offer to install is kept for two weeks. On an iPhone, the page says how to add it to the home screen (iPhones not yet tested).

### Changed

- EDGEmobile needs REDnode 0.47.2 or later, and EDGEphone needs REDnode 0.105.1 or later.
- EDGEmobile's zip has EDGEphone in it: one download for both.
- The phone's status line comes back as soon as V is in the world after a load.

### Fixed

- The phone in the game answers the mouse: clicks, typing and scrolling reach its screen and its apps (with REDnode 0.50.0).
- The game no longer crashes on launch when the phone is open while the game starts.
- A load that starts while the phone reads the game no longer shows in the log as a failure, and no longer hides a real one.
- Scrollbars on the phone and in its apps follow the theme: thin and square, in the theme's colour, instead of the browser's default.
