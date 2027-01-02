---
title: Design
---

# EDGE<span class="y">mobile</span> design

EDGEmobile is a phone operating system for Cyberpunk 2077, built as a [REDnode](https://edgemodders.github.io/REDnode/) app. One phone shows on two screens:

- **In the game**, as a phone drawn over the game by REDnode's overlay.
- **On the player's real phone**, as a web app they open from a QR code and can install to their home screen (a PWA).

The phone's home screen shows an icon for each **mobile app** installed in it. Other modders write mobile apps and players install them. The first is **Chooms!**, Night City's social feed, to be designed after the OS works.

This page is for developers. It records what was decided, how it will be built, and each phase with its test. Anything marked *proposed* is not agreed yet, and anything marked *unverified* has not been tried.

## Decided

Agreed with the user on 2026-10-28 and 2026-10-29.

| What | Decision |
|---|---|
| What it is | A REDnode app, built, downloaded and installed apart from REDnode, with its own repo (this one), version, changelog, zip and Nexus page |
| Why now | It is a side project ahead of REDnode's schedule, because it may change and improve REDnode itself. REDnode's schedule resumes after it |
| The two screens | A phone view in the game, on REDnode's overlay and HUD, and a real-life endpoint that a real phone opens and can install as a PWA |
| How a real phone reaches the PC | A REDnode Node mod runs a web server on the PC, behind a free Cloudflare quick tunnel (`https://….trycloudflare.com`). EDGEmobile sets up the tunnel itself: the player never uses Cloudflare's command line and makes no Cloudflare account |
| Where the phone app comes from | The player's PC, through the tunnel: the shell, the `mobile` library, the mobile apps and the live game data. A tiny fixed **loader** page lets the installed app find the PC again after a restart (option D in [Installing on the phone](#installing-on-the-phone-pwa); agreed 2026-10-29, to be tried in M1) |
| How a phone gets in | The game shows a QR code. The phone scans it and shows a pairing code. The game shows the same code with **Allow** and **Deny**, and the player allows it |
| Who gets in | Only a phone that has the QR code's link with its one-time key **and** was approved by someone at the PC. Either alone gets nothing (see [Pairing and security](#pairing-and-security)) |
| How players are told | That the tunnel gives the PC a private web address, always together with how the two conditions keep others out. Never "exposes" (see [What players are told](#what-players-are-told)) |
| First screen after pairing | The EDGEmobile home screen, with no apps installed at first |
| Mobile apps | Made by third-party modders and installed by players. They unpack into a folder inside EDGEmobile's REDnode folder, where EDGEmobile finds them |
| Using apps | Tap an icon to open its app. Swipe left or right to cycle through the apps. There is an easy way back to the home screen |
| Dock buttons | Phone, Messages, Camera and Browser, from the prototype. On a real phone they open the phone's own dialer, messages, camera and a browser tab. In the game there is no dock for now (the user, 2026-10-29) |
| Look | The **Chooms! prototype** design canvas (the user's artifact; its Home screen is the basis for the OS), with the **Night City Mobile UI** design system |
| Themes | **Night City** (the design system) by default, and **Edgemodders** (this repo's house style: yellow, cyan, green, the grid). One theme for both screens, kept on the PC (the user, 2026-10-29) |
| The phone in the game | **EDGEphone**, a REDnode app of its own, in this repo, so it is pinned and switched apart from EDGEmobile: a transparent, borderless window, a phone frame in the game's own UI red with the OS inside. Only the frame drags it around the screen; it can be pinned to the HUD. EDGEmobile keeps its own window for connecting a phone (the user, 2026-10-29) |
| The first app | Chooms!, the social media app, discussed once the OS is built |

## How it fits REDnode

This repo holds two REDnode packages: `edgemobile`, installed in `red4ext/plugins/REDnode/apps/edgemobile/`, and `edgephone`, the phone in the game, in `apps/edgephone/` (from 0.0.6; the user, 2026-10-29).

| Part | Where | What it does |
|---|---|---|
| Node mod | `edgemobile/mod.mjs` | Runs the web server and the WebSocket on `127.0.0.1`, starts and watches the tunnel, keeps paired phones and the phone's state, finds mobile apps, and answers both screens |
| The OS (the shell) | `edgemobile/shell/` (pairing and the clock from M2; the OS from M3) | The OS, served by the mod to the real phone and to EDGEphone |
| EDGEphone | `edgephone/` (from 0.0.6), its own package | The phone in the game: the frame, with the shell from 127.0.0.1 in its screen. It asks EDGEmobile's service for the screen's address |
| Service | `edgemobile/service.mjs` (from 0.0.6) | Gives EDGEphone, and only EDGEphone, its screen's address with a local session, and the mod's run (it changes when the mod restarts) |
| Connect window | `edgemobile/connect/` (from M2; the drawer in 0.0.4 and 0.0.5) | Onboarding in the game: the QR code, the pairing code with Allow and Deny, and the list of paired phones |
| Mobile apps | `red4ext/plugins/REDnode/mobile-apps/<id>/`, beside EDGEmobile's folder (from M4) | One folder per installed app, with its own `mobile-app.json` |
| Tunnel program | `<pkg.dataDir>/cloudflared/<version>/cloudflared.exe` | Cloudflare's `cloudflared`, fetched on first use (see [The tunnel](#the-tunnel)) |
| Paired phones | `<pkg.dataDir>/phones.json` | Each phone's public key, its name and when it was last seen. Nothing in it is secret |

REDnode's parts it uses: Node mods (`main`), page windows, Pin to HUD, `pkg.dataDir`, `game` and `api` for the game's time and place, and services and roles (`use`) for app back ends.

## Onboarding a real phone

The sequence the player sees, the first time:

| Step | In the game | On the phone |
|---|---|---|
| 1 | The player opens EDGEmobile's **Connect a phone**. The first time, it says it will fetch Cloudflare's tunnel program (its size, from GitHub) and asks to go on | |
| 2 | EDGEmobile fetches `cloudflared`, checks its SHA-256 against the one pinned in EDGEmobile's source, starts the local server and the tunnel, and reads the tunnel's address | |
| 3 | The window shows a QR code, with "Scan this with your phone's camera" and a countdown | |
| 4 | | The player scans it. The phone opens the loader, which shows the PC's phone page full screen. The page connects and shows a pairing code, such as `482 913` |
| 5 | The window shows "A phone wants to connect: **482 913**", with the phone's browser and system, and **Allow** and **Deny** | "Check that the game shows the same code" |
| 6 | The player checks the codes match and presses **Allow** | |
| 7 | The phone shows in **Paired phones** | The loader keeps the phone's signing key and the PC's page shows the EDGEmobile home screen, with no apps yet |
| 8 | | The loader offers **Install** (Add to Home screen) |

After a game restart, the tunnel's address is new (see [The tunnel](#the-tunnel)), so the phone has to find the PC again. A phone already paired does not need the pairing code again. It scans the QR code once more, either with its camera or with **Scan the code** in the installed app, and the home screen comes back, with no pairing code and no Allow (from M2).

### What the QR code holds

`https://mobile.edgemodders.ai/#h=<tunnel host>&k=<one-time key>` (from M2; the loader was on GitHub Pages in M1).

- The part after `#` (the fragment) never leaves the phone, so the loader's host never sees the tunnel's address or the token. The loader reads it and shows `https://<tunnel host>/` in a full-screen frame.
- The loader is served from one fixed address, so the installed app keeps working after the tunnel's address changes (see [Installing on the phone](#installing-on-the-phone-pwa)).

## Pairing and security

The tunnel gives the player's PC a web address on the internet, so their phone can reach the game from anywhere. The address alone lets no one in. A phone gets in only when **both** of these are true:

| Condition | How it is checked | What it stops |
|---|---|---|
| **1. It has the QR code's link, with its one-time key** | The key is 128 random bits, carried after the `#` in the link. It works once, and only for about a minute | Anyone who finds or guesses the address, and anyone who tries keys: 128 bits cannot be guessed in any number of tries. An old QR code from a screenshot or a stream has already expired |
| **2. Someone at the PC approved it** | The game shows the phone's pairing code with **Allow** and **Deny**. Nothing happens until the player presses Allow | A phone that got a valid link anyway, for example a viewer who saw the QR code on a stream and scanned it first: the player sees a code that does not match their phone and presses Deny |

Neither condition is enough alone. A valid link without approval waits until it expires. Approval can only be given to a phone that brought a valid link.

**What anyone else gets.** The tunnel serves the shell's static files and the pairing screen to anyone, since a phone needs them before it has a key, and the installed mobile apps' own files (`/apps/<id>/...`), which are code too (`web.mjs` says so in its header; corrected here on 2026-12-31 with the user's word, after the wiki drafts found this section saying they needed a key or session). None of them hold game data or secrets, and serving them reaches nothing in the game. Everything else (game data through the WebSocket, an app package's pictures at their `/media/<token>` addresses, handed only to a signed-in screen) needs a valid one-time key or session. A request without one gets the same short refusal every time, with no hint of what was wrong, and nothing reaches the game.

The rules that keep it that way:

| Rule | Why |
|---|---|
| One pairing waits at a time. Repeated tries from one address are answered more slowly | No one can flood the player with requests or approval dialogs |
| A paired phone proves itself by signing a fresh challenge with a key its browser will not give out. The PC keeps only public keys (from M2; in M1, the hash of a session key) | A copy of `phones.json` lets no one in |
| **Paired phones** lists each phone with **Disconnect**, which drops its key | The player can remove a phone at any time |
| A phone can do only what EDGEmobile and its apps offer. It never reaches REDnode's `api`, the MCP server or files | A paired phone cannot run code in the game |
| The server listens on `127.0.0.1` only | A phone reaches it only through the tunnel, never over the home network |
| Only the PC's own page may open the WebSocket: its `Origin` header must be the tunnel's own address | Other websites the phone visits cannot use the session |
| Each signature names the origin the phone talks to, and the loader signs only for the page in its own frame, naming that page's origin (from M2; see [M2 plan](#m2-plan)). Through the tunnel, only the loader may frame the PC's page | A QR code made by someone else, naming another address, gets the loader to show that site, but nothing it gets works at the player's PC. A copy of `phones.json` holds no secret |
| Closing EDGEmobile, or the game, stops the server and the tunnel | Nothing stays open after the game |

**Cloudflare carries the traffic.** A quick tunnel ends HTTPS at Cloudflare's edge, so the traffic is decrypted there before it travels on to the PC. *Proposed, later:* encrypt the WebSocket's messages end to end with a key carried in the QR code's fragment, which Cloudflare never sees.

### What players are told

Players should know the tunnel is there, and in the same breath how it keeps others out, so it reads as what it is: a private, locked connection. Say "a private web address" or "reachable from your phone". Avoid words like "exposes" or "open to the internet", which suggest nothing guards it.

*Proposed* text for the Connect window, shown before the first tunnel starts:

> EDGEmobile gives your PC a private web address through Cloudflare, so your phone can reach the game from anywhere. Only a phone that scans this code, and that you allow here, can connect. You can disconnect it at any time, and the address closes when the game does.

*Proposed* text for the Nexus page:

> **How your phone connects, and how others are kept out.** EDGEmobile starts a free Cloudflare tunnel that gives your PC a private web address for your phone. A phone gets in only when both are true: it scanned the QR code shown in your game, whose one-time key works once and expires in a minute, and you pressed Allow in the game after checking its pairing code. Anyone else who reaches the address is refused. Connected phones can be removed at any time, and the address closes with the game.

REDnode has no permission yet that tells the player a package starts a tunnel or another program, so EDGEmobile says it itself, as above. A REDnode permission for it is on the [list for REDnode](#what-it-may-ask-of-rednode).

## The tunnel

A Cloudflare quick tunnel gives a free HTTPS address with no account. It always needs Cloudflare's `cloudflared` program. No JavaScript version of its protocol is known to us.

| Step | How |
|---|---|
| Fetch | `cloudflared-windows-amd64.exe` from Cloudflare's GitHub releases, at a version pinned in EDGEmobile, checked by a pinned SHA-256, kept in `<pkg.dataDir>/cloudflared/<version>/`. The same idea as REDagent's fetch of the Agent SDK. `cloudflared` is Apache-2.0 licensed, so shipping it in the zip is allowed too, but it would make the zip much larger |
| Start | The mod starts the **tunnel keeper** (`server/keeper.mjs`), a small Node process run with REDnode's own host program (`ELECTRON_RUN_AS_NODE=1`; the packaged host runs it as Node 24.21, checked 2026-10-29). The keeper runs `cloudflared tunnel --no-autoupdate --metrics 127.0.0.1:<port> --url http://127.0.0.1:<port>` and reads the `https://….trycloudflare.com` address from its output |
| Ready | Only when the metrics port's `/ready` answers **and** trycloudflare.com's own name servers have the new name. A public resolver asked too early remembers "not found" for 60 s (the zone's negative TTL), which broke the first check outside the game. Took 2 to 4 s after the address appeared |
| Stop | REDnode ends a mod's thread with no last call, so the mod cannot stop `cloudflared` itself. The keeper holds a link to the mod and stops `cloudflared` 15 s after the link is gone (checked outside the game). **Stop the tunnel** in the window stops it at once. The game ending ends both through REDnode's job object (*unverified*) |
| Keeper started detached | Node ends the children it starts when its process ends (they go into a job object of Node's own; found outside the game). Detached, the keeper outlives a restart of the mod's process and stays in REDnode's job |

Limits of quick tunnels, from Cloudflare's docs (*check again in M1*):

| Limit | Effect on EDGEmobile |
|---|---|
| A random address that changes each time the tunnel starts | The phone has to scan again after each game start. A fixed address needs a Cloudflare account and a named tunnel |
| Meant for testing, with no uptime promise | Fine for a game companion. Say so on the Nexus page |
| About 200 requests in flight at once | Plenty for one player's phones |
| No Server-Sent Events | Live updates go over a WebSocket |

**Keeping the address across restarts of the mod.** REDnode restarts a mod when its files change while hot reload is on, and a new tunnel means a new address. The mod uses one fixed local port, chosen at first start and kept in `<pkg.dataDir>/settings.json`, and writes the keeper's link port and token to `<pkg.dataDir>/tunnel.json`. A restarted mod links to the keeper again and keeps the address, and paired phones only reconnect (checked outside the game, and in it on 2026-10-29).

## The OS

The OS is one web app, the shell, shown on both screens. Its first screen is the home screen from the prototype's **Home screen** artboard.

### The home screen

| Area | Content |
|---|---|
| Status line | District and weather, from the game (the user's rule, 2026-10-29: the game's own values, left out where the game has none). The prototype's temperature is left out: the game has none |
| Clock | Night City's time in large type, with a red rule and the date below, as `Friday, 28 October 2077`, on both screens (the user's rule, 2026-10-29) |

What the game offers, read from REDnode's game API reference for 2.5 (*unverified* in the game until M3):

| Value | In the game | Shown as |
|---|---|---|
| Time | `TimeSystem.GetGameTime()`: days, hours, minutes and seconds | The game's time |
| Date | No calendar date. The game counts days since the playthrough began and shows no date | 1 January 2077 plus the game's day count, so the date turns with the game's nights |
| Weather | The script `WeatherSystem` gives only rain (intensity and kind). The named weather (sunny, fog, smog, toxic rain, sandstorm) is not reachable from scripts | Rain now. The named weather if M3 finds a way to read it, possibly as a REDnode request |
| Temperature | None (only vehicles' and audio's) | Left out |
| District | `GetCurrentDistrict` exists | The district |
| No save loaded | No game time at the main menu | The last game time read, frozen and dimmed, with "No signal from Night City" |
| App grid | Four columns. Each app is its icon (64 px, cut corner) with its name below, and a yellow badge for new items. More apps than fit go on further pages, swiped sideways, with page dots above the dock |
| Empty state | With no apps installed: a panel saying no apps are installed yet and where they go. This is what every player sees first |
| Dock | Phone, Messages, Camera, Browser |

### Opening apps and getting home

| Action | What happens |
|---|---|
| Tap an icon | Its app opens full screen |
| Swipe left or right | The next or previous app, cycling through them in home screen order. *Proposed:* along the home bar at the bottom of the screen, as phones do, so the swipe does not clash with apps that scroll sideways |
| Swipe up on the home bar, or tap it | Back to the home screen |
| In the game | Mouse drags do the same as swipes. *Proposed:* `Esc` inside the phone goes home first, then closes |

An open app stays open while the player uses other apps, until the phone needs its memory (*proposed*).

### The dock on each screen

| Button | On a real phone | In the game |
|---|---|---|
| Phone | Opens the phone's dialer (a `tel:` link) | *Proposed, later:* the game's own phone or a contacts app. Hidden or greyed until then |
| Messages | Opens the phone's messages (an `sms:` link) | *Proposed, later:* EDGEmobile's own messages app |
| Camera | Takes a photo with the phone's camera (a file picker with `capture`, or the camera through `getUserMedia`, which HTTPS allows) | *Proposed:* a picture of the game, without the overlay, kept in EDGEmobile's gallery. Needs a REDnode call for it (see below) |
| Browser | Opens the phone's browser | *Proposed, later* |

Photos from either camera go into one gallery on the PC, so an app like Chooms! can post them.

### One phone, two screens

*Proposed:* both screens show the same phone. Installed apps, badges, notifications and each app's data are kept by the mod on the PC and shared. Each screen moves around on its own: opening an app on the real phone does not open it in the game.

### The phone in the game

| Question | Proposal |
|---|---|
| How it shows | A REDnode page window shaped like a phone, at 390 × 844 CSS px scaled to fit the screen's height (*unverified:* REDnode windows have no zoom setting yet) |
| During play | Pin to HUD keeps it on screen. Unpinned, it shows with the overlay (F10) |
| Opening it | From the launcher for now. A key of its own needs REDnode support (see below) |
| How it talks to the mod | Through REDnode's page calls to its own mod, not the tunnel |

## Mobile apps

A mobile app is a folder in `red4ext/plugins/REDnode/mobile-apps/<id>/`, beside EDGEmobile's own folder. It is plain web files, shown inside the shell.

*Proposed* `mobile-app.json`:

```json
{
  "id": "chooms",
  "name": "Chooms!",
  "version": "0.1.0",
  "author": "Edgemodders",
  "description": "Night City's social feed.",
  "entry": "index.html",
  "icon": "icon.svg",
  "requires": { "edgemobile": ">=0.1.0" }
}
```

| Question | Proposal |
|---|---|
| How it runs | In a sandboxed frame inside the shell, so an app cannot read the shell's session key, another app's data, or the page around it |
| How it talks | Through a small `mobile` library EDGEmobile gives every app: which screen it is on, its badge, notifications, its own storage on the PC, photos from the gallery, the game's time and place |
| A back end in the game | An app that needs the game, or work done on the PC, ships a REDnode package beside it, and calls it through EDGEmobile by package id or by role (`use`, REDnode 0.44.0). The phone never calls REDnode directly |
| How its files reach the real phone | Through the tunnel, behind the session key, cached by the phone page. How a sandboxed frame loads them is a spike item in M4 |
| Installing | A mod manager unpacks the app's zip into `mobile-apps/`. EDGEmobile finds it at start, and while it runs when the folder changes |

**Why beside, not inside.** While REDnode's hot reload is on (it is for developers, not for players), any change inside a package's folder restarts its mod. An app installed inside EDGEmobile's folder while the game runs would restart EDGEmobile's server, and the tunnel's address could change. In a folder of its own beside it, it does not, and an update of EDGEmobile never touches the apps a player installed.

## Chooms!

*Agreed with the user on 2026-10-30.* Night City's social feed, the first mobile app. The look is the **Chooms! prototype** canvas (Feed, Post and comments, Profile) in the Night City Mobile UI design system. The user chose to build Chooms! before the general M4 work, since it may change what the OS needs: C1 builds the parts of M4 it uses, and M4 then makes them general for other modders.

| Part | Where it runs |
|---|---|
| The app: Feed, Post and comments, Profile, DMs, Search, Me, **You Might Already Know** | A mobile app, on both screens |
| The accounts, the post cycle, the stored history | A Chooms! REDnode package on the PC |
| Posts, comments and replies in character | REDagent (`agent.ask`, the player's Anthropic key): **Sonnet** for posts, **Opus** for DMs (the user's choice) |
| Images | An image model that edits: it takes the person's portrait or body image and one of their place images with a text prompt, and returns the post's picture. A setting picks it: **Nano Banana Pro** (Google's, the default, through the player's Gemini key in REDnode's shared keys, permission `keys:gemini`) or **GPT Image** (OpenAI's edit endpoint `images.edit`, which takes several input images with a prompt, through the player's OpenAI key, `keys:openai`; the user's choice, 2026-11-10). REDnode's shared keys hold an OpenAI key already: EDGEmat's Reshape uses it, and the user tested it there. Each model's exact name, limits and price: *unverified*, checked against Google's and OpenAI's own docs when C4 is built (other sites name OpenAI's current model GPT Image 2, April 2026, with up to 16 input images per edit) |
| Settings | A REDnode window from the Chooms! package, on the PC |

### Accounts

| Kind | Who (examples) | Shows in the app | Follow | Choom Request and DMs |
|---|---|---|---|---|
| Main cast | Judy, Panam, Jackie, River, Kerry | Once V has met them in the game; then in **You Might Already Know** until V follows | V may follow them | They may follow V and send V a Choom Request. V cannot send one, only accept theirs. Once V accepts, they and V can DM each other |
| Story figures | Kurt Hansen, Hanako, the fixers | In Search once V has become aware of them through the game, never before | V may follow them; they post only if V follows them | No |
| Delamain | The cab company's AI | Once V has met him | V may follow him | DMs, yes (the user's choice). Proposed: like the main cast, he sends V a Choom Request |
| Corporations | Militech, Arasaka, Kang Tao and others | Their posts in the feed | V may follow them | Never: no Choom Request, no DMs |
| Gangs (C3, the user's addition, 2026-11-25) | Maelstrom, Tyger Claws, Valentinos, 6th Street, Voodoo Boys and the other major gangs | Their posts, only while V is in a district they operate in, at most one gang post per cycle ([C3 plan](#c3-plan)) | V may follow them | Never |

An NPC who is dead in V's playthrough stops posting.

### The post cycle

Every **N minutes** (a setting), only while V is in the world (`game.state().world`):

1. Read the game: the district, the time, the story points V has passed, who is alive, the state of each relationship.
2. **Corporations:** each one present in V's current district posts with the **corporation chance** (a setting). Which corporations are in which district is a table in the package.
3. **People:** each account that may post (main cast V has met, story figures V follows; enabled in the settings; alive) posts with the people's chance, at most a set number of posts per cycle.
4. **Social moves:** a main cast member V has met may follow V, or send a Choom Request, as the relationship allows.

A person's post is one of three kinds:

| Kind | Needs | What it is |
|---|---|---|
| Text | Nothing | The fallback, always possible |
| Selfie (the most common image post) | **Post images** on for that NPC, their portrait, at least one setting image | The NPC up close (smiling, laughing, whatever fits), the background from one of their setting images, no activity |
| Activity | The same, their body image, and an activity for that setting | The NPC placed in the setting doing one of its activities ("working on her car"). Without a body image it becomes a selfie |

Delamain is an AI whose only body is the face on his cabs' screens (the user's call, 2026-11-29): he has a portrait and no body image or places. His photo posts are one kind, **Face**, weighted as selfie and activity together: his face from the portrait, its expression, colours and glow changed to show the feeling under the caption. The scene line describes only how the face changes, and C4 sends the portrait alone to the image model (`faceOnly` in `store.mjs`; the dossier tool and the settings window give him a portrait only).

Photos at places are spaced out (the user's ask, 2026-11-29), so no one seems to fast travel around the city: after a person's selfie or activity photo, their next one waits at least **placeGapDays** of game time (a setting, 1 by default, 0 to 14), and their posts are text until then. The next one is never at the same place as the last, unless they have only one place. Each photo post keeps its place's file (`placeKey`) for that, so removing a place does not confuse it.

Images being allowed does not mean every post has one, and setting images being present does not mean they are always used: the weights of the three kinds are settings. For an image post, the app picks the setting and the activity (or none for a selfie), Sonnet writes the caption and a line describing the scene ("Judy at her desk in her apartment, editing a braindance, the headset pushed up"), and the app builds the image prompt from a template with that line: the portrait and the setting image go to the image model with it, and for an activity the body image too (the portrait is the face, the body image the whole person: their build and clothes). With no images, the post is text.

### Settings (a REDnode window, on the PC)

| Section | Settings |
|---|---|
| General | Chooms! on or off; check for posts every N minutes; the people's chance to post per check; the corporation chance; the most posts per check; the weights of text, selfie and activity posts; the models (Sonnet posts, Opus DMs); the image model (Nano Banana Pro or GPT Image); spending caps per day (proposed) |
| Each person (not corporations; Delamain included, with only his portrait) | On or off; **Post images**; a **portrait** (their face, their picture in the app); a **body** image (head to toe, for activity photos); any number of **setting images**, each with a one-line description and its activities, one per line (Panam: the Aldecaldos camp; "working on her car", "around the campfire", "polishing her rifle") |
| Keys | Whether REDagent's Anthropic key and the shared key for the chosen image model (Gemini or OpenAI) are set; where to set them |

The images are kept in the package's data folder, at most 1440 pixels on their longest side as WebP (the window makes a picked image smaller before it sends it). They reach the image service only as part of an image request, which the window says.

**Bundled pictures and places** (the user's plan, 2026-11-10; kept as dossiers in the repo since 2026-11-21). Chooms! ships with a portrait, a body image and places for each person, so a player starts with photos ready; the player can then add, change or remove them. The author fills a dossier for each person in the repo, outside the game:

| Step | How |
|---|---|
| The dossiers | `chooms/dossiers/<id>/`, one per person in the roster: `portrait.<png, jpg or webp>`, `body.<...>`, and `places/<name>.<...>` each with `places/<name>.md` beside it (`# The place`, then what they might do there, one per line). A `README.md` in each says who they are, what is needed, and a checklist; `chooms/dossiers/README.md` has the rules and a table of everyone's progress. Places were written as suggestions (2026-11-21): a `.md` with no image yet is a place still to take |
| Fill them | Drop images in by hand. Or set them in Chooms!'s settings window in the game and copy them in with `node tools/chooms/export-content.mjs` (each place becomes an image and its `.md`, named from its line). Photo mode screenshots, taken by the user |
| Check | `node tools/chooms/dossiers.mjs` makes each image at most 1440 pixels across, as WebP, in place (the user's choice, 2026-11-21: the repo stays small; the originals are the user's to keep elsewhere), brings the checklists and the table up to date, and stops on a place with no `.md`, two portraits, or a folder that is no one. It uses sharp, the tools' own library (`tools/chooms/package.json`, not shipped), installed on first use. Then commit |
| Build | `dossiers.mjs --build` writes `chooms/rednode/content/`: `content.json` (each person's images, lines and activities) and the images in `content/people/<id>/`, each named by a hash of the image. Git ignores it. `tools/release/zip.mjs` builds it into the release zip and `tools/deploy.ps1` into the game on this PC, so the dossiers are all that is committed |
| A player's first start | Chooms! copies each bundled picture and place into the player's own data folder and notes it as applied. From then on they are the player's: a place removed stays removed, and a portrait of their own is kept |
| An update | New bundled pictures and places are added; what the player changed stays. A bundled portrait or body image that is new replaces the old bundled one only if the player has not chosen their own. A bundled place the player already has (the same image, by its hash) is not added twice |
| Reset to default | A button for each person with bundled pictures: the player's own for that person are removed, and the bundled ones are copied in again |
| Corporations and gangs (the user's ask, 2026-11-25) | Each has a dossier too, with one image: `portrait.<...>`, its profile picture (a gang's tag or one of its own in its colours, a corporation's logo on a building or a screen, from photo mode, filling a square, shown in a circle). No body image or places, since their posts are text: `dossiers.mjs` stops on one. Built into `content/` as a person's portrait is, copied in at the first start, and shown as the account's avatar in place of its initials. The settings window does not list them, so a player does not change it; the bundled picture is all there is. `chooms/dossiers/README.md` has a second table for them |

*Shipping the pictures:* photo mode screenshots are fine to ship in a free mod (the user's decision, 2026-11-21: photo mode is built into the game, and its pictures are shared across the internet). Chooms! stays free and says it is not affiliated with CD Projekt RED.

### Playthroughs

History belongs to a playthrough (the user's choice). Proposed: on first seeing a playthrough, Chooms! writes a random id into a game fact (`quests.setFact`), which the game keeps in its saves, so every save of that playthrough reads the same id back (*unverified*: that REDnode's facts are saved with the game is for the C2 spike). Each post and message keeps the game time it was made at. Loading an older save of the same playthrough drops what was made after that save's game time, as that branch of the story did not happen. Hand-written test posts (C1) stand for the time before the history began and are never dropped.

### What each NPC knows: no spoilers

| Layer | How |
|---|---|
| Story points | A list of story points, each a quest state or a fact; a knowledge card per NPC per story point. A prompt carries only the cards for points V has passed |
| Met, alive, relationship | The codex's characters and the contacts (met); a second contact or facts (alive). See [C2 spike](#c2-spike-what-the-journal-holds) |
| Texts with V in the game | Read from the journal through REDnode's `api`: each contact's conversations, messages and V's replies, with game times ([C2 spike](#c2-spike-what-the-journal-holds)) |
| The model's own knowledge | The model knows the whole story from its training. Each prompt says plainly that nothing past V's story points has happened, and a cheap check pass reads each post against the story points not reached before it is shown. That lowers leaks; it cannot rule them out |

The knowledge cards are content work, about 15 to 25 story points per main NPC: drafted by Claude, checked by someone who knows the game.

### In this repo, and released on its own

Chooms! lives in this repo beside EDGEphone (the user's choice, 2026-10-30), with its own version, changelog, release zip (a file of its own in each EDGEmobile release) and Nexus Mods page. Other phone apps will follow, from Edgemodders and from other modders, and every one unpacks into the same folders in the game:

| In the repo | In the game | What |
|---|---|---|
| `chooms/rednode/` | `red4ext/plugins/REDnode/apps/chooms/` | The REDnode package: the post cycle, the history, the settings window |
| `chooms/mobile/` | `red4ext/plugins/REDnode/mobile-apps/chooms/` | The mobile app, shown in the phone |
| `docs/chooms/changelog.md` | | Its changelog, for its releases and its Nexus page |

### What it needs from REDnode and REDagent

| Need | Why |
|---|---|
| More context, no tools, and a model choice in `agent.ask` ([REDnode #54](https://github.com/Edgemodders/REDnode/issues/54), filed 2026-11-21) | A post's context (the person's cards, recent posts, the scene) is larger than the 8,000 characters REDagent keeps today, and needs no tools. Package questions already run on Sonnet, so posts (C3) need no model choice; DMs (C5) want Opus |
| The game's events for a fight: V's combat state changing, and an NPC killed or defeated with its affiliation (not in REDnode on 2026-11-25: [REDnode #61](https://github.com/Edgemodders/REDnode/issues/61), filed the same day) | Gangs remember the fights V has with them ([C3 plan](#c3-plan)). Events only, never polling (the user's rule) |
| The texts between V and a contact, and V's contacts, from the journal | NPCs aware of their history with V; "met" for the main cast. The C2 spike read them through `api` as it is; nothing new is needed, unless reading one subtree in one call turns out to be needed for speed |

### Phases

| Phase | What |
|---|---|
| C1 The app | The M4 parts it needs: `mobile-app.json`, the app in a sandboxed frame, the `mobile` library, the bridge from the app to its package through EDGEmobile. The screens from the prototype with stored data: Feed, Post and comments, Profile, DMs, Search, Me, You Might Already Know; follow, Choom Request and accept. The playthrough id. The settings window, with the images. Hand-written posts, no AI yet, to test the app |
| C2 The game's story | A spike: facts, journal, texts, contacts, who is alive, whether facts are saved. Then the story points and cards for the first cast, who V is aware of, and the corporations by district |
| C3 Posts | The cycle with Sonnet, entities by district, NPCs commenting and liking, follows and Choom Requests, the spoiler check, the caps; gangs on their turf, and the fights V has with them ([C3 plan](#c3-plan)) |
| C4 Images | The bundled pictures and places for the cast, from the user's photo mode screenshots (the dossiers in `chooms/dossiers/`, built 2026-11-21). Selfies and activities from the person's portrait, body image and places, with the scene line from the post: Nano Banana Pro or GPT Image, a setting, each with the player's own key. Cached on the PC, 1080 × 1080. Both tried on the same posts, for how well each keeps a person looking like themselves. *Since 2027-01-02* ([C4 plan](#c4-plan)): three models (Nano Banana 3 too), one cap for text and images, the models' 1K squares |
| C5 DMs | Conversations with Opus, remembering earlier ones. Each reply carries their mood now as posts do (the user's ask, 2026-11-29): the cards in the order the save passed them with `when`, the mood rule, and the second check for tone (`MOOD_RULE`, `#mood` and `#check` in `posts.mjs`, shared, not copied). In a private talk with V the mood may show more openly than in a post. Johnny's thread too, which only V has, with his cards and rule (see below) |
| M4 Mobile apps | The C1 parts made general for other modders: a sample app and a guide |

**Johnny Silverhand: in, from `relic`** (the user's call, 2026-11-29, after first deferring him: "Johnny commenting during the game is a core behavior of the storyline"). His engram is alive in its way, an AI with his own thoughts and acts in the story, so he is a person, not a fan account. He comes in once the save has passed `relic` (Playing for Time). He never posts and never has images; no public account, profile, search result, follows or requests, since no one in Night City knows he is in V's head. He comments under V's posts and under others' posts in V's feed, and answers when V replies to him. Only V sees what he says, and it looks it: set apart in the theme's cyan, in italics, marked "Only you can see this", never counted, liked or answered by anyone else, and left out of the comments other people's questions read, so no one reacts to it. His lore (the user's rule, the same day): the public record from before 2077 always (Samurai, the war, the 2023 bombing as history tells it); his own memories only as his cards give them back; the present as his cards say; the future never. His 17 cards (`cards/johnny.md`, with `Says:` for `Posts:`) were reviewed by the user with no changes on 2026-11-29. Built the same day ([C3: built](#c3-built-the-code-2026-11-25), "Johnny"); his DMs come with C5, carrying his cards and mood as everyone's do.

### C1 plan

*Agreed with the user on 2026-10-30.* The app with hand-written posts, and the parts of the OS it needs. EDGEmobile becomes 0.1.0, Chooms! starts at 0.1.0.

**The OS (EDGEmobile 0.1.0):**

| Part | How |
|---|---|
| Finding apps | Each folder in `red4ext/plugins/REDnode/mobile-apps/` with a `mobile-app.json` (see [Mobile apps](#mobile-apps)), plus `"package": "chooms"`: the REDnode package that is its back end. Read at start and when the folder changes. The folder moves there from inside EDGEmobile's own |
| The home screen | The app grid shows each app's icon, name and badge. A tap opens the app full screen; a bar at the bottom goes home |
| The app's frame | `<iframe sandbox="allow-scripts allow-forms">`, without `allow-same-origin`, so the app runs in an origin of its own: it cannot read the shell's session, the loader's key or another app. Its files come from `/apps/<id>/` on the same server. Its page may not fetch anything itself (`connect-src 'none'`): everything goes through the shell. That a sandboxed frame loads its scripts and styles under that rule is a spike item (*unverified*) |
| The `mobile` library | `/mobile.js`, for apps: `mobile.call(name, ...args)` calls its package; `mobile.on(event, handler)` gets its package's events; `mobile.screen` (`'game'` or `'phone'`); the theme, which follows the shell; `mobile.badge(n)`; `mobile.home()` |
| The bridge | The app posts a message to the shell; the shell checks it comes from the frame of the app it opened and sends it over its signed-in WebSocket; EDGEmobile's mod calls that app's package through REDnode's services, naming the app and the screen. The package's events come back the same way to the screens that have the app open. A phone reaches only the package its app names, never REDnode's `api` |
| Images | The package hands out a short-lived address for each image (`/media/<random>`), served by EDGEmobile. No image is reachable without one |

**Chooms! 0.1.0:**

| Part | How |
|---|---|
| The screens | From the prototype, in plain HTML and the shell's Night City styles: Feed (with the chooms online strip), Post and comments, Profile, DMs, Search, Me, You Might Already Know. On a profile, **Follow**, and **Accept** when that NPC has sent a Choom Request; **Message** once they are chooms |
| The loading screen | The prototype's **Loading screen** artboard (added by the user on 2026-10-30): yellow `#fcee0a`, "Chooms!" in Teko 700, "// Night City's social feed", twelve segments lighting in turn (still, with reduced motion), "Loading feed", and the crew's silhouettes at the bottom. Shown from the moment the app opens until its package has sent the feed, then the Feed. The same on both screens and in both themes: it is the app's own look, not the shell's. If the package does not answer within 10 s, the screen says Chooms! needs its REDnode package switched on, and keeps trying. Teko ships with the app (Fontsource woff2, OFL), so it loads from the PC like the shell's fonts |
| The accounts | `roster.json` in the package: each account's id, name, handle, kind, initials and colour, bio, and (corporations) the districts they post in. For C1, a few accounts with hand-written posts, comments and one Choom Request, so every screen can be tried. Who V has met and is aware of comes in C2; until then the test accounts all count as met |
| History | Per playthrough, in the package's data folder: posts, comments, likes, follows, requests, DMs, each with the game time it was made. The playthrough's id goes into a game fact; loading an older save drops what came after it (see [Playthroughs](#playthroughs)) |
| DMs | V can write to a choom. Replies come in C5; until then the message just stays sent |
| The settings window | General (the settings above, saved, used from C3 on) and each person: on or off, Post images, the portrait, setting images with a description and activities. Images picked from the PC, kept in the package's data folder. A hand-written post can use a setting image, to try images on both screens before C4 |

**Checked outside the game:** the harness grows a second package and an app: an app reaches its own package and nothing else, a frame cannot reach the shell's session, a media address works only for its image and only for a while, the history follows the playthrough and drops a later branch.

**Test:** in the game and on the phone: every screen, follow, accept, a DM, the settings window with a portrait and a setting image, and an older save loaded back.

### C1: built

Built on 2026-10-30: EDGEmobile 0.1.0 (with EDGEphone 0.1.0) and Chooms! 0.1.0. Deployed with `tools/deploy.ps1`, which now copies Chooms!'s package to `apps/chooms` and its mobile app to `mobile-apps/chooms`.

| Part | Where | How it came out |
|---|---|---|
| Finding apps | `edgemobile/server/apps.mjs` | Each folder of `red4ext/plugins/REDnode/mobile-apps/` with a `mobile-app.json` whose `id` is the folder's name, an `entry` that exists and optionally an `icon` and a `package`. Watched: an app unpacked or removed while the game runs shows or goes within a second. A broken one is named once in the log. The old `mobile-apps/` inside EDGEmobile's folder is gone |
| Serving apps | `edgemobile/server/web.mjs` | `/apps/<id>/<file>`, only inside that app's folder and only known file types. Each app page comes with its own rules: `sandbox allow-scripts allow-forms` (no `allow-same-origin`), `connect-src 'none'`, scripts, styles, fonts and images from the server only, framed only by the shell. Fonts carry `Access-Control-Allow-Origin: *`, since a sandboxed page's origin is opaque and fonts load with CORS |
| The `mobile` library | `edgemobile/shell/mobile.js`, served at `/mobile.js` | `mobile.ready`, `mobile.call(name, ...args)`, `mobile.on(event, handler)`, `mobile.screen`, `mobile.theme` (the page's `data-theme` follows the shell), `mobile.home()`. Badges come from the package, not the page |
| The shell | `edgemobile/shell/index.html`, `phone.js` | Installed apps on the home screen before Settings, with their badge. An app opens full screen in a sandboxed frame, with a bar at the bottom to go home. Messages from the frame are taken only from the frame of the app that is open |
| The bridge | `edgemobile/server/bridge.mjs` | A screen's `app-call` goes to the app's package as `mobile({ app, screen, call, args })`, the only function a phone reaches. The package's `mobile` events go to the screens with the app open; a `badge` event also updates the home screen. At most 16 calls at once per screen, 15 s each |
| Images | the bridge | A package marks an image `{ $media: 'path' }` inside its own data folder; the screen gets `{ url: '/media/<random>' }`, good for an hour. A path that leaves the package's folder gives nothing, and no file path reaches a screen. It assumes REDnode keeps each package's data folder beside EDGEmobile's (`packages/<id>`), as its logs show (*unverified* as something REDnode promises) |
| Chooms!'s package | `chooms/rednode/`: `mod.mjs`, `store.mjs`, `service.mjs`, `roster.json`, `seed.json` | 22 accounts: 7 main cast, Delamain, 8 story figures, 6 corporations (their districts are a first guess, for C2 to check). The service answers EDGEmobile only, for the Chooms! app only: state, feed, post, profile, me, threads, thread, search, follow, accept, like, likeComment, comment, newPost, send |
| Playthroughs | `chooms/rednode/mod.mjs`, `store.mjs` | Once V is in the world, the fact `chooms_playthrough` holds the playthrough's id (set the first time). One history file per playthrough. Every follow, accept, like, post, comment and message keeps its game time (the hand-written ones are kept on any save: below, "After the second C1 test"); a follow or a like that changed back and forth keeps each change, so going back finds the value it had then |
| Test data | `chooms/rednode/seed.json` | Five accounts V has met (Judy, Panam, Jackie, River, Kerry): Jackie a choom with an unread message, Judy following V with a Choom Request, six posts with comments, two of them corporations' |
| The app | `chooms/mobile/` | The prototype's screens: the loading screen, Feed (Chooms and You Might Already Know strips), Post and comments, Profile (Follow, Accept choom, Message), DMs (Choom requests, threads), a thread, Search, Post (V writes), Me. All text is set as text. The silhouettes are the user's own image; Teko 700 ships with the app (Fontsource 5.3.0, OFL) |
| The settings window | `chooms/rednode/settings/` | Posting (on or off, the check interval, the chances, the most per check, the weights of text, selfie and activity posts, the models, a daily cap) and People (on or off, Post images, the portrait, the body image, places with a description and activities, and Reset to default for a person with bundled pictures). Images are chosen in a picker drawn in the window (below, "After the first C1 test") and checked to be PNG, JPEG or WebP, up to 12 MB. **Try a post with it** makes a hand-written post with that place's image |

**Changed from the plan:** V can write posts of their own (the prototype's Post tab). Chooms! keeps the last playthrough's feed at the main menu rather than showing nothing. A refusal "V is not in the world yet" ends Chooms!'s round of reads, as in EDGEmobile 0.0.8.

**Checked outside the game:** the harness's new `apps` mode (52 checks, all passed) runs Chooms!'s package beside EDGEmobile's mod with a stand-in `rednode` that gives each package its own identity, services between them and quest facts:

- the apps list with Chooms!'s icon and page; the app's page with its sandbox, `connect-src 'none'` and its frame rule; its font for an opaque origin; `/mobile.js`;
- nothing outside an app's folder (`..` in several spellings), no unknown app, no unknown media address, no app through the tunnel with no tunnel;
- a call for an app not installed, a call with a bad name, and Chooms! answering anyone but EDGEmobile or for another app: all refused;
- at the main menu "load a save"; once V is in the world, a playthrough id in a fact and the open app told; the feed, its order, the chooms and You Might Already Know; search and profiles only for who V knows of; Accept, then messages; no accept without a request; follow; likes, comments, an empty comment refused; unread messages and the badge on the home screen and in the app; V's own post;
- a portrait and a place sent in pieces, not-an-image refused, a test post whose image and portrait come as media addresses that give the image, with no file path on the screen;
- an older save: what came after it gone, what came before it kept; an even older one: the accept, the posts and the likes gone too; a new playthrough with its own history, then each playthrough's own again;
- a media path leaving the package's folder gives nothing, a media address ends;
- an app unpacked while the game runs shows, and goes when removed;
- in headless Chrome: the shell opens Chooms! in its sandboxed frame, the app's scripts run and call its package, the shell cannot reach into the frame, the loading screen says what is missing when the package is off, and once a save is loaded the feed shows; clicked through to a profile, the DMs and a thread; and inside EDGEphone's window, at its 0.8 scale.

The 61 earlier checks (full, relink, auto, boot) passed again.

*Unverified until the C1 test:* that REDnode's quest facts are kept in the game's saves (the playthrough id rests on it); the file picker in an overlay window in the game; the sandboxed frame in REDnode's Electron and in Chrome on Android; images through the tunnel; and that REDnode's services carry the bridge's calls and events as the stand-in does.

**C1 test** (EDGEmobile and EDGEphone 0.1.0, Chooms! 0.1.0, REDnode 0.47.2 or later):

| # | Step | Expect |
|---|---|---|
| 1 | Start the game. F10, the **Mod Manager** | **Chooms!** listed beside EDGEmobile and EDGEphone. Switch all three on |
| 2 | At the main menu, open EDGEphone | The home screen shows the **Chooms!** icon, yellow, before Settings |
| 3 | Tap **Chooms!** | The yellow loading screen with the crew, then "Load a save: your feed belongs to the playthrough you play" |
| 4 | Load a save | Within a few seconds the Feed: Jackie under Chooms, Panam, River and Kerry under You might already know, then Judy's post, Jackie's, Militech's, Arasaka's |
| 5 | Tap Judy's name. **Accept choom**, then **Message**, write and send | "You and Judy Alvarez are chooms now", then the message in the thread |
| 6 | Back to the Feed. Tap Panam, **Follow** | Her sunset post joins the feed |
| 7 | Like Judy's post, open it, write a comment | The count goes up by one; the comment is the last one |
| 8 | **DMs**: open Jackie's thread | The badge on the DMs tab, and on the home screen's icon, drops by one |
| 9 | **Post**: write something, **Post** | It is first in the feed |
| 10 | Open **Chooms!**'s window from the launcher. **People**, **Judy Alvarez**: **Choose image** for the portrait, and for the body, then **Add a place**, a line about it and two activities, **Try a post with it** | The window's own picker, in the window: Steam screenshots, Pictures and the other folders across the top, an image's preview when selected, **Use this image**. On the phone, Judy's new post with the place's image, and her portrait as her picture. Her line in the list says portrait · body · 1 place |
| 11 | On your Android phone, open the installed app, **Chooms!** | The same feed, the image too |
| 12 | Save the game. Follow Kerry. Load the save you just made | Kerry is not followed again |
| 13 | On the phone, **Settings**, **Edgemodders** | Chooms! turns to the Edgemodders colours; its loading screen stays yellow |

Send back: anything that did not match, and the lines of `red4ext/logs/rednode-mods.log` with `[edgemobile]` or `[chooms]` in them.

**After the first C1 test (2026-10-31).** Steps 1 to 9 passed on the user's Android phone. At step 10 the system's file picker opened on the desktop, behind the game, and held REDnode's cursor until the user found it with Alt+Tab; after two cancels the buttons opened nothing. An overlay window is drawn off screen, so a native dialog has no place over the game. The settings window now draws its own picker: the mod lists a folder's subfolders and PNG, JPEG and WebP images (newest first, at most 1000 of each), with shortcuts across the top (the game's Steam screenshots, photo mode's folder if there is one (*unverified* as the game's), Pictures, Downloads, Desktop, Documents, the drives); a selected image's preview comes back as a data address, and **Use this image** has the mod copy it into the package's folder after the same checks. It opens again in the folder the last image came from. The channel reaches only this package's own window on the PC, never a phone. 8 new checks in the harness, 60 in all, passed. Also from this test: an empty portrait showed a broken-image mark (now an empty frame), and the in-game phone did not answer the cursor at all.

**Why the in-game phone takes no clicks** (found 2026-10-31, outside the game, with REDnode's Electron 44.7.0 and its preload, EDGEphone's page and a page at 127.0.0.1 in its screen). EDGEphone is a `file://` page and its screen is a frame from `http://127.0.0.1`, so Chromium runs the screen in a process of its own. REDnode sends the cursor with `webContents.sendInputEvent`, which reaches only the page's own process: a click over the screen lands on EDGEphone's page, at the frame, and never inside it. Keys typed after focusing a field in the frame don't arrive either. It is the same with the window off screen (CPU or shared texture), hidden or shown, with DevTools' `Input.dispatchMouseEvent` on the page, and with site isolation switched off. A frame from the same address, in the same process, gets the click (the control). A mobile app's sandboxed frame inside the shell is a further process, so it would need the same. What works: DevTools' input sent on the frame's own session (`Target.setAutoAttach` with `flatten`, then `Input.dispatchMouseEvent` and `Input.dispatchKeyEvent` with that session), at the point mapped into the frame (through EDGEphone's 0.8 scale): the click and the typed text arrived, as real input. Raised as REDnode [#31](https://github.com/Edgemodders/REDnode/issues/31) with the user's approval on 2026-10-31, with that shape: the host sends input over a cross-process frame through the frame's own DevTools session. Earlier tests on this PC did not catch it: the EDGEphone and 0.0.7 tests used the real phone for every tap, and no M3 result records a tap in the game.

**The C1 retest passed (2026-11-10).** On the user's laptop, with the release tooling's build, steps 4 to 13 passed as written, on the in-game phone (REDnode #31's input into frames, REDnode 0.50.0 and later) and on Android: the feed with every hand-written post, accepting Judy and a message, following Panam, a like and a comment, the DMs badge, V's post, the settings window's picker with a portrait, a body image and a place and the test post with its image, the same feed on the phone, an older save undoing a follow, and the Edgemodders theme. Earlier, on 2026-11-01, the user tapped through the in-game phone on the PC. **C1 done.**

**After the second C1 test (2026-11-01, on the user's PC, with REDnode 0.50.1).** The feed showed only Arasaka's post, Judy's profile said "No posts yet", and following Panam added nothing. The save is the playthrough Chooms! has used since 31 October, and four older saves of it had been loaded since (the log's "An older save: what came after it is dropped"). The hand-written posts are written the first time a playthrough is seen, dated up to six hours before that game time, so an older save dropped all but the two oldest (Kerry's, not followed, and Arasaka's). Fixed: what the seed writes (posts, their comments, messages) is marked and kept on any save; what V and, from C3, the people do is dropped as before. The playthrough's history file was put aside (`3.json.bak`) so the seed is written again. Also from this test, the user's change: each person has a **body** image beside the portrait, head to toe, for photos of them doing something at a place (Judy at her desk, Panam working on her car); the portrait stays their face and their picture in the app. Without a body image an activity photo becomes a selfie. 2 new checks in the harness, 62 in all, passed. *Not explained:* this playthrough's id is 3, not a large random number, and no log line shows Chooms! choosing it; the fact may have been set by hand in an earlier test.

### C2 spike: what the journal holds

*Run on 2026-11-13 and 11-14 on the user's PC, with the game running.* `tools/c2/journal-scan/` is a read-only REDnode package: each time V enters the world it reads the loaded save's journal through `api` (Get and Is functions only) and writes it to a JSON file in its own data folder. That file is game data: it stays on the PC and is never committed. Two saves were read, and they turned out to be two playthroughs:

| | The late save | The earlier save |
|---|---|---|
| V | Corpo, feminine (the codex's `v_corpo_f`) | Corpo, masculine (`v_corpo_m`) |
| Where in the story | Act 2 and Phantom Liberty, late | Act 1, Phantom Liberty just begun |
| Quests seen (not inactive) | 136 | 51 |
| Contacts | 54 | 28 |
| Phone messages, V's replies | 231, 37 | 59, 13 |
| Codex entries | 344, with 332 descriptions | 248, with 237 descriptions |
| Calls through `api`, time | 15 754 in 253 s | 5 221 in 76 s |
| Texts (LocKeys) resolved with `loc.text` | 2 651; the 197 empty ones are all codex subtitles, which the game leaves blank | 956; 154 empty, the same |

**What can be read, and how:**

| What | Functions (on `gameJournalManager` unless named) | What comes back |
|---|---|---|
| Quests | `GetQuests({stateFilter}, [])`, then `GetChildren(e, filter, [])` | Each quest's id, path (`quests/main_quest/act_01/...`, `ep1/...`), kind (`GetType()`: MainQuest, SideQuest, MinorQuest, StreetStory, Contract, CyberPsycho, CourierSideQuest), title (`GetTitle(jm)`), state, and the game time it changed (`GetEntryTimestamp`). Under it: phases (no text), objectives (`GetDescription()`, with their own state and time, `GetIsObjectiveOptional`) and quest descriptions (`gameJournalQuestDescription.GetDescription()`) |
| Contacts | `GetContacts({stateFilter}, [])` | id, name (`GetLocalizedName(jm)`), `IsKnown(jm)`, `IsCallable(jm)`, Caller or Texter, state. Some people have two contacts, one for before and one for after a story turn (the late save has both `jackie` and `jackie_dead`) |
| Texts | `GetConversations(contact, [])`, `GetMessagesAndChoices(conv, [], [])` | Each conversation's title, state and time; each message's text, image (a TweakDB id, mostly `0x0`), state and time. The messages list also holds V's replies (`gameJournalPhoneChoiceEntry`, which has `GetText` but no `GetSender`); every other message's sender is `NPC` |
| The codex | `GetCodexCategories({stateFilter}, [])`, three levels down | Categories (Database, Characters, Other Locations, Tutorials; base game and Phantom Liberty each have their own), groups (`fixers`, `quests`, `open_world`...), entries (`GetTitle()`, `GetImageID()`) and their descriptions (`gameJournalCodexDescription.GetTextContent()`) |
| The game time | `GetTimeSystem(...).GetGameTimeStamp()` | Seconds, the same clock as the journal's timestamps |

**What it means for Chooms!:**

| Need | From the journal |
|---|---|
| The lifepath and V's body | The codex's V entry (`v_<lifepath>_<m or f>`) and which prologue quest succeeded (`q000_corpo`, ...) |
| Story points | The main quests' states and their objectives' states, each with a game time: enough to say "V has passed this point" and when. Phantom Liberty's quests sit under `ep1/` |
| Who V has met | The codex's character entries unlock as V meets people, and contacts say known and callable. Together they are a better "met" than facts |
| Who is alive | Partly: a second contact like `jackie_dead`. The rest needs facts (not read in this spike) |
| What NPCs know of their texts with V | Every conversation, message and reply V picked, in order, with game times |
| Bios for prompts | The codex descriptions V has unlocked, in the player's language: what V knows of each person, no more |

**Cost.** One round trip per call, 60 calls a second or so: a full read is far too slow for each load (four minutes on a late save). Chooms! should read only what it needs (the main quests' states, the codex's characters, the contacts of its cast), which is a few hundred calls, and keep the rest for when a prompt needs it. If that is still slow, a REDnode request for one call that returns a journal subtree would cut it to one round trip (*unverified* whether it is needed).

*Unverified:* why the earlier save has no `jackie` contact at all; whether contact ids are the same in every language (they look like it: ids are not texts); whether a save from another lifepath names V's codex entry the same way.

### C2 plan

*Agreed with the user on 2026-11-16.* The code parts first (1, 2, 4, 5, 6), tested in the game, while the cards are written.

| # | Part | How |
|---|---|---|
| 1 | Chooms! reads the journal | On each load, a small read: V's lifepath and body, the main quests' states, the codex's characters, the contacts of Chooms!'s cast. A few hundred calls, not 15 000. Again every few minutes while V plays |
| 2 | Story points | `chooms/rednode/story.json`: about 30 points through the main story and Phantom Liberty, each a quest or objective reaching a state. Written by hand: ids and states only, no game text |
| 3 | Knowledge cards | For each main cast member and each story point, a short card: what they know and feel by then. Drafted by Claude in its own words, checked by the user. The 7 main cast first |
| 4 | Who V has met | The codex's characters and the contacts. Replaces C1's stand-in (every test account counts as met). People V has not met stay out of the feed and search |
| 5 | Who is alive | A second contact (such as `jackie_dead`), and a small read-only check of facts for the main cast |
| 6 | Corporations by district | The 6 corporations' districts checked and corrected |
| 7 | Tests | In `tests/run.mjs`, with a stand-in journal: an early save, a late save, a second playthrough |
| 8 | The user's test | In the game and on Android: an early and a late save show different people and different knowledge |

**When the cards are made.** Once, ahead of time, for the whole story, and shipped in Chooms!'s package (`chooms/rednode/cards/`). Every player gets the same cards. What differs is which ones a prompt carries: on each load Chooms! reads that save's journal, works out the story points V has passed, and gives each NPC only the cards for those points. A player on an Act 1 save gets Act 1 knowledge; loading a late save of the same or another playthrough gets late knowledge, at once, with nothing to make.

| Made when | What | Where |
|---|---|---|
| Ahead of time, once | The knowledge cards, for every story point | In the package, committed |
| On each load | Which story points this save has passed, who V has met, who is alive | Read from the journal, not kept |
| While playing | What happened in Chooms! (posts, comments, DMs) | The playthrough's history, with game times (C1) |

Where the story branches (who lives, who V romanced, which ending path), a card names the condition it needs (a quest state, an objective, a fact), and only matching cards count. Why not have the model write cards while the player plays: cards made ahead are checked by a person, cost nothing to run, read the same for every player, and cannot leak a later point, since a card is chosen by the save's state, not written by a model that knows the whole story.

The cards are files in the package, so a player who opens them can read later story points. That is the game's own story, told in Claude's words; it is the same as reading a wiki.

### C2: built (the code parts)

Built on 2026-11-16: parts 1, 2, 4, 5, 6 and 7 of the plan. The knowledge cards (part 3) come next.

| Part | Where | How it came out |
|---|---|---|
| The journal read | `chooms/rednode/journal.mjs` | `readStory`: each story point by its path (`GetEntryByString`, `GetEntryState`, and `GetEntryTimestamp` for a point passed), the lifepath (the prologue quest finished), the codex's characters (both characters categories, their groups and entries), the contacts the roster names (`IsKnown`). 16 calls at a time. About 350 calls on a late save, by the spike's counts (*unverified* in the game: the time it takes) |
| When it reads | `chooms/rednode/mod.mjs` | Each time V arrives in the world (a load), before the app is told, so a load never shows the people of the save before it; then every 3 minutes. A read that fails for another reason than a load is logged once and tried again in 3 minutes; the feed shows meanwhile |
| Story points | `chooms/rednode/story.json` | 32 points: the prologue, Act 1 and 2, Phantom Liberty, and the cast's own quests (Jackie's farewell, Evelyn, Panam's family, Rogue and Johnny, Misty). Each a path and `done` or `started`. Lifepath quests too (only the Corpo one seen). No game text: our own notes for the card writer |
| Who V has met | `roster.json` (`game`), `store.mjs` | A person is met when one of their codex entries is unlocked or one of their contacts is known. C1's `test` flag is gone. The summary is kept with the playthrough's history (`story`) and replaced on each read, so an older save simply knows fewer people |
| Who has died | `roster.json` (`game.dead`) | A condition: a contact known (`jackie_dead`) or a story point passed (`heist`). Only Jackie so far: the main cast's other deaths come with the endings, which no save has reached yet. Someone who has died leaves the chooms strip and You Might Already Know, is marked **Remembered** on their profile, keeps their posts and messages, and takes no new messages ("They are gone.") |
| Corporations by district | `roster.json` | Checked against the codex's district entries (read on the PC, not copied): Arasaka gains Santo Domingo (Arroyo), Militech loses Santo Domingo, Biotechnica is the Badlands only (the protein farms), Petrochem gains Dogtown (the stadium) and keeps Santo Domingo (Arroyo). Militech's and Petrochem's Badlands and Kang Tao's City Center are still a guess: the codex names neither |
| The settings window | `settings/window.html`, `window.js` | A **Story** tab: V's lifepath and body, the story points passed of 32, who V has met, who is gone |

**Ids not yet seen in a save** (*unverified*): River's codex entry and contact (`river_ward`), Kerry's contact (`kerry_eurodyne`; his codex entry was seen), the Nomad and Street Kid prologue quests. The quest the spike's notes took for River's first (`sq012_lost_girl`) starts with Elizabeth Peralez; River comes in later, if at all.

**Checked outside the game:** the stand-in `rednode` has a journal in the spike's shapes (entries by path, the codex's two characters categories, contacts that are known or not). 8 new checks in `apps`, 79 in all, passed with `boot`'s 20: an early save (Corpo, feminine, one story point, C1's five people met); a late save (five points, done and started, a failed quest counting as started; Jackie gone, Hanako and Vik met, Kerry not), with Jackie out of the chooms strip, remembered on his profile, his messages kept and no new one; Hanako found by search and Kerry not; under 500 calls for a read; no read again on the next ticks; a codex that cannot be read still showing the feed, logged once; back to the early save, Jackie a choom again and Hanako unknown again. Also fixed in the tests: `apps` and `boot` turn off the tunnel's start-with-the-game setting that `auto` leaves on, which had made `apps` start a real tunnel.

**C2 code test** (Chooms! with these changes, EDGEmobile 0.1.0, REDnode 0.50.0 or later). What the two saves should show comes from the spike's scans:

| # | Step | Expect |
|---|---|---|
| 1 | Start the game, load the late save (Corpo, at "Meet Hanako") | In `red4ext/logs/rednode-mods.log`, a line `[chooms] The story: corpo, feminine, 31 of 32 story points, met 15, gone: jackie (… calls, … s)` |
| 2 | Open Chooms!'s window from the launcher, the **Story** tab | V: Corpo, feminine. Story points passed: 31 of 32. Met: 15 people, all but River. Gone: Jackie Welles |
| 3 | On the phone, Chooms!, the Feed | Jackie is not under Chooms. The hand-written posts of the people V follows still show, Jackie's too |
| 4 | Tap Jackie's name | **Remembered** beside his tag. No Message button |
| 5 | DMs, Jackie's thread | His messages, then "Jackie is gone. Their messages stay." No box to write in |
| 6 | Search `kerry`, then `river` | Kerry found (his codex entry is unlocked in this save). No River |
| 7 | Load the earlier save (the other playthrough, Corpo, masculine) | The log's line: `corpo, masculine, 18 of 32 story points, met 13, gone: jackie`. The Story tab says the same |
| 8 | Search `kerry` and `kurt` | Neither: V has not met them in that playthrough |
| 9 | Load the late save again | The Story tab back to 31 of 32 and 15 met |

Send back: anything that did not match, the `[chooms]` lines of the log, and how long the read took (the line's seconds).

### The C2 code test on the laptop (2026-11-21)

Run by the user on the laptop, with the zips of that day. The laptop's saves are not the two scanned on the PC: its earlier save is a feminine V, and its late save has not met Kerry. So the counts differ from the table above, but they agree with what those saves hold.

| Save | The log's line | Met (the Story tab) |
|---|---|---|
| Late | `corpo, feminine, 31 of 32 story points, met 14, gone: jackie (263 calls, 0.6 s)` | The 13 below and Kurt Hansen (the Story tab, sent by the user); gone: Jackie Welles |
| Earlier | `corpo, feminine, 18 of 32 story points, met 13, gone: jackie (178 calls, 1.7 s)` | Dakota Smith, Delamain, Hanako Arasaka, Mr. Hands, Jackie Welles, Judy Alvarez, Misty Olszewski, Padre, Panam Palmer, Regina Jones, Rogue Amendiares, Viktor Vektor, Wakako Okada |

| Step | Result |
|---|---|
| 1 to 5, 7, 8 | Passed. Kerry is not found in step 6, right for this save (he is not among the met) |
| 9 | **A bug**: back on the late save, the Story tab still showed the earlier save (18 of 32). Loading another playthrough whose story had been read before changed no story, so the window was not told, and the log had no story line. Fixed the same day (9c98558): the window is told whenever the playthrough, its time or its story changes, and each load logs its story line. Two new checks. Steps 7 and 9 checked again on the laptop the same day, with the Story tab open: it followed each load. **Passed** |

**The C2 code test passed on 2026-11-21.**

The read takes well under 2 seconds in the game: 0.6 s for 263 calls, 1.7 s for 178.

Also seen: at step 9's load, `Could not read the game: The game did not answer within 5 seconds`, then a good read 2 seconds later. A call made while the game is loading, not a failure. Kept in the log (the user's choice, 2026-11-21), in case something else causes it one day.

Fixed from the same run: the phone's scrollbars follow the theme (4bc0186), and Chooms!'s search box is a normal box at the top, with everyone V knows listed under it and narrowed as the player types (7c34505).

### Sharing a post (built 2026-11-21)

Asked for by the user on 2026-11-21: a Share button on Chooms!'s posts, on a real phone only, to post on TikTok, Instagram, Facebook and the like. Agreed the same day: the post shared as a picture, its photo cropped to a square, with a line naming the docs site; built before the knowledge cards.

| Part | Where | How |
|---|---|---|
| The share sheet | `edgemobile/shell/mobile.js`, `phone.js` | `mobile.share({ title, text, files })` for any mobile app, and `mobile.canShare`. The shell calls the phone's own share sheet (`navigator.share`), which lists the apps the player has installed: TikTok, Instagram and Facebook have no web address to post through, and a Chooms! post has no public link. `canShare` is false in the game and in a browser that cannot share images. The shell takes up to one PNG, JPEG or WebP image of at most 8 MB, a title and a text. The app's tap activates the shell's frame too, so the sheet may open (*unverified* on Android until the test) |
| The loader | `docs/phone/index.html` | Its frame allows `web-share` (its cache name raised to `edgemobile-loader-4`) |
| The card | `chooms/mobile/card.js` | The post drawn on a canvas, 1080 pixels wide, at most 1920 tall (TikTok's 9:16): Chooms!'s title, the post's panel with the avatar, name, tag, handle, time, its words (at most 18 lines) and its photo cropped to a square from its middle, the likes and comments, and "Chooms! for Cyberpunk 2077" with `edgemodders.github.io/EDGEmobile`. The theme's colours and fonts |
| The button | `chooms/mobile/app.js` | Share beside Like and Comments, on a real phone only. The text shared: the post's words, then "— Name (@handle) on Chooms! for Cyberpunk 2077" and the docs site's address. The card is kept, so if drawing took longer than the phone allows after a tap, a second tap shares at once |
| Media images | `edgemobile/server/web.mjs` | Served with `Access-Control-Allow-Origin: *`, as fonts already are, so the app's page (an opaque origin) can draw them. A media address is its own key (random, good for an hour), so this lets no one see an image who could not before |

Checked against "Pairing and security": nothing changes in pairing, the tunnel or what a phone may reach. What is shared leaves the phone only to the app the player picks, and never names the PC or its address.

**Checked outside the game:** the media address answers with CORS; in Chrome, the card is a 1080-pixel PNG, a post with a photo and a long post stay within 1920 pixels (`tests/.out/shots/share-card-1.png`, `-2.png`). Not checkable outside a phone: the share sheet itself.

**Share test** (Android, the phone paired; the new EDGEmobile and Chooms! zips; the loader updates by itself):

| # | Step | Expect |
|---|---|---|
| 1 | In the game, Chooms! on the phone in the game | No Share button on posts |
| 2 | On the real phone, Chooms!, the Feed | A Share button at the right of each post |
| 3 | Tap Share on a post with a photo | The phone's share sheet, with your apps. Pick one that takes pictures (Instagram, TikTok, Messages): the card is there, the photo cropped square |
| 4 | Share to a notes or messages app | The post's words, the "— Name (@handle) on Chooms! for Cyberpunk 2077" line and the address |
| 5 | Tap Share, then close the sheet | Nothing else happens: no error |
| 6 | Switch the theme to Edgemodders, share again | The card in yellow, as the theme |

**The share test passed on 2026-11-21**, all six steps, on the user's Android phone.

### C2: the knowledge cards (drafted 2026-11-21)

Part 3 of the [C2 plan](#c2-plan): the main cast's cards, then the fixers' and the other story figures' (the same day), drafted for the user's review. **The user reviewed them on 2026-11-21 ("The knowledge cards look good"), with no changes, and the cards test passed the same day: C2 done.**

| Part | Where | How |
|---|---|---|
| More story points | `chooms/rednode/story.json` | 15 points for the cast's own quests, so their cards follow their lives: Judy (Clouds, Maiko, the dive at Laguna Bend), Panam (the Basilisk, the Raffen Shiv), River (the case, the hunt for his nephew, dinner at the farm), Kerry (meeting V, Samurai's reunion and gig, his crisis, the Us Cracks, his choice, the marina). Their paths and what happens in each were read from the game's own journal file (`base\journal\cooked_journal.journal`, through REDcode, kept in the scratchpad, not committed); they are marked `"from": "journal"`, as no save has reached them yet. River's first point is now `river-law` ("I Fought the Law" is his first quest after all). 47 points in all |
| The cards | `chooms/rednode/cards/<id>.md` | One file per person: `## start` (who they are before the story touches them), then `## <point>` for each story point that changes what they know. Each card says what they **know**, how they **feel**, and what they might **post** about. Our own words, V without pronouns, only what that person would know, neutral where the story branches (romances, how a deal ends). The rules are in `cards/README.md`. 45 cards: Judy 10, Kerry 8, Panam 6, Jackie 6, Misty 6, Viktor 5, River 4. Jackie's stop at the heist |
| The loader | `chooms/rednode/cards.mjs` | `loadCards` reads them when Chooms! starts and stops on a file that is no one or a heading that is no story point; `cardsFor` gives a person's cards for a save: `start`, then each point passed, in the story's order. C3's posts will carry them |
| The Story tab | `settings/window.js`, `mod.mjs` | A line "Knowledge cards for this save": for each person V has met, how many cards apply now |

**For the user's review** (the content; the lines least certain first):

| Card | The doubt |
|---|---|
| River, `river-law` | That working with V put him at odds with his department in that quest |
| Misty, `relic` | Whether Misty knows by then that V is sick |
| Kerry, `kerry-holdin` | That Kerry learns of Johnny in V's head in that quest |
| Kerry, the order of his points | Samurai's reunion and gig are placed before his crisis, the Us Cracks and his choice; the order only matters for how a prompt reads |
| Judy, `evelyn-gone` | Says plainly that Evelyn took her own life; it is the game's story, but a softer line is possible |

**Checked outside the game:** every card file is a person and every heading a story point; a save's cards come in the story's order; a typo in a heading, or a file that is no one, stops the load; the Story tab's counts for an early and a late save. 112 checks, all passed.

**The fixers and the other story figures** (added 2026-11-21, at the user's request: "What about the fixers in the game that V meets and talks to?"):

| Part | What |
|---|---|
| Two more fixers | Dino Dinovic (City Center) and El Capitan, Muamar Reyes (Santo Domingo), in `roster.json` as story figures. Their codex and contact ids (`dino_dinovic`; `el_capitan` and `muamar_el_capitan_reyes`) were seen in the user's save on 2026-11-14. Each has a dossier in `chooms/dossiers/` with two suggested places. Dexter DeShawn is left out: he dies early, so he could post only in early saves |
| 12 more story points | `wakako-first` (V and Jackie's prologue job for Wakako), `regina-psychos` and `regina-psychos-all` (Psycho Killer begun and done), one "every gig in the district done" point per fixer (the game's `quests/street_stories/<district>/<district>_reward` quests: Watson, Westbrook, City Center, Heywood, Santo Domingo, the Badlands), `rogue-date` (Blistering Love), `delamain-job` and `delamain-mind` (Epistrophy, Don't Lose Your Mind). Paths from the game's journal file, titles and descriptions through REDcode's `loc_get`. 59 points in all |
| No card per gig | There are dozens of gigs, and reading each one's state would roughly double a journal read. A fixer shows in Chooms! only once they have been in touch with V about work, so their `start` card already says V is one of their mercs; the district's "all done" point is the one gig card |
| 37 more cards | Rogue 5, Regina 4, Wakako 4, Padre 4, Dakota 2, Dino 2, El Capitan 2, Mr. Hands 3; Delamain 4, Hanako 4, Kurt Hansen 3. 82 cards for 18 people; every account but the corporations has a `start` card (checked offline) |
| Not covered | Pacifica has no "district done" quest in the base game's journal, and Phantom Liberty's journal (Mr. Hands's Dogtown gigs, Hansen's own quests) has not been read, so Hands and Hansen have only the Phantom Liberty points already in `story.json` |

More lines least certain, for the review: Rogue's `panam-met` (why she sent V to Panam, and what V got in return) and `rogue-johnny` (that she learns of Johnny in V's head when Chippin' In starts); Padre's `start` (that he knew Jackie and Mama Welles well); Mr. Hands's and Kurt Hansen's Phantom Liberty cards (how much each knows of V's work, and when); Delamain's `heist` (that Jackie died in his cab); Hanako's `heist` (what Arasaka said in public about her father's death).

All 82 cards, the doubts and the story points are also in a document for the user's review, [Chooms! knowledge cards](https://claude.ai/artifact/D1ZqR2v3PiaD4uE774kyfv) (private to the user); the files in `chooms/rednode/cards/` are the source.

**Checked outside the game (with the fixers):** 113 offline checks, all passed.

**Cards test** (in the game, after the review): load the late save and open the Story tab. "Story points passed" now counts of 59, and a new line, "Knowledge cards for this save", lists each person V has met with a number. With the late save scanned on the PC (2026-11-14, 33 of 59 points) it would read: Judy Alvarez 6, Panam Palmer 4, Jackie Welles 6, Viktor Vektor 4, Misty Olszewski 5, Kerry Eurodyne 1 (met through his codex entry, so only his start card), Rogue 4, Hanako Arasaka 4, Mr. Hands 3, Kurt Hansen 3, Wakako Okada 3, Delamain 2, Padre 2, Regina Jones 2, Dakota Smith 1, and Dino Dinovic and El Capitan 1 each if V has met them; River is not met in it. Then load an earlier save: fewer cards for most.

**The cards test passed on the PC on 2026-11-21** (run before the review, at the user's choice; the review may change the cards' words, not how many apply). The late save: corpo, feminine, 33 of 59 points, 17 met, Jackie gone, read in 306 calls and 1.4 s; every count as above, Dino and El Capitan 1 each, River not met. The other save (another playthrough, masculine): 21 of 59, 15 met (no Kerry, no Kurt Hansen), 228 calls, 3.7 s with the PC short of memory; Hanako 2, Mr. Hands 1, Panam 2, Rogue 3, Wakako 2, fewer than the late save, but Delamain 4, Misty 6, Padre 3 and Viktor 5, more: that playthrough has done Delamain's quests and some side work the late one has not, so "earlier" means less of the main story, not less of everything. No errors logged. The PC ran slowly during the second load: about 168 of 173 GB of memory committed, with 32 REDbridge processes from VS Code windows (REDcode's and EDGEdeck's bridges, about 1 GB each), not Chooms!.

## Installing on the phone (PWA)

A web app installs on a phone's home screen when it is served over HTTPS with a manifest and a service worker. The tunnel gives HTTPS. But an installed app is tied to the address it came from, and a quick tunnel's address changes each start, so an installed app served from the tunnel would break after every restart.

The phone app itself comes from the player's PC (agreed 2026-10-29). The shell, the `mobile` library and the mobile apps then always come from the same install, so third-party apps run against the library they were written for, and the live game data comes straight from the game. Option A, the whole shell on GitHub Pages, was dropped for that reason: its version could differ from the player's EDGEmobile and the apps on their PC.

| Option | Good | Bad |
|---|---|---|
| **D. Everything from the PC, plus a tiny fixed loader** (*agreed, to be tried in M1*) | The loader is a small static page at a fixed address. It keeps the session key, scans the new address after a restart, and shows the PC's page full screen in a frame. Everything that matters comes from the PC. The loader almost never changes, so it cannot fall out of step | The loader needs a fixed address (GitHub Pages at first). A frame needs care with the camera (`allow="camera"`) and with `tel:` and `sms:` links, which must open from the whole page (both checked on Android in the M1 test). How iPhones treat an installed app showing another site in a frame is *unverified* |
| B. Everything from the PC, no loader | Simplest. Nothing hosted | The installed app breaks at each game start, so installing is pointless. The player scans again in the browser each session. The fallback if D fails |
| C. A fixed address per player | No scanning after restarts | Needs a Cloudflare account and a named tunnel, or a small Edgemodders service that maps each PC to its current address |

**The loader's own origin.** Every Edgemodders docs site shares the origin `edgemodders.github.io`, so the key the loader keeps would sit in storage those sites share. Agreed 2026-10-29: from M2 the loader is at `https://mobile.edgemodders.ai/`, an origin of its own (see [M2 plan](#m2-plan)).

### M5: built

Built on 2026-12-21 (the user's go of 2026-12-21, plan of 2026-12-18). Most of M5 came with M1 and M2 and passed on Android then: installing the loader, its service worker, the offline screen ("Can't reach your game"), **Scan the code**, the loader's own address. M5 finished the rest, in `docs/phone/` (live at https://mobile.edgemodders.ai/ once pushed, since GitHub Pages serves it) and `tools/brand/`:

| Part | What |
|---|---|
| An adaptive icon | `icon-maskable-512.png` (manifest `purpose: "maskable"`): the dark ground to every edge, everything drawn inside the middle circle (80% across) that every Android icon shape keeps, so Android no longer shrinks the cut-corner icon onto a white circle. Drawn from `tools/brand/icon.html?maskable` by `render.ps1 -PhoneIcons` |
| An iPhone icon | `apple-touch-icon.png`, 180 × 180, the same drawing; with `apple-mobile-web-app-capable` and its title |
| **Scan the code** on the icon | The manifest's `shortcuts`: holding the installed app's icon offers **Scan**, which opens `./?scan`. The loader then goes straight to the camera where the phone has Chrome's barcode reader, and otherwise opens as usual. **Cancel** on the camera now tries the game the phone knows (before, it showed "Can't reach your game" at once) |
| The offer to install | Now at the top of the screen, clear of the other panels and the phone's dock. **Not now** is kept for 14 days in the loader's storage (`edgemobile.installNotNow`); before, it came back at every visit. It closes when the app is installed |
| On an iPhone | Safari has no install button for a page, so outside the installed app the loader says how: "tap Share, then Add to Home Screen", with **OK** (kept 14 days like Not now). *Unverified on a real iPhone* (MB3) |
| The service worker | Its cache is `edgemobile-loader-5`, with the two new icons; `./?scan` opens from the cache too |

**Checked outside the game** (`node tests/all.mjs --offline`, 203 of 203 on 2026-12-21; the new mode `loader`, `tests/loader.mjs`, 18 checks): the real loader served from 127.0.0.1 in headless Chrome; every icon at the size the manifest says; Chrome's own manifest and installability checks with no errors; the service worker serving the page; the offer to install above the other panel, Not now kept across a visit; the iPhone hint with an iPhone's user agent, OK kept; the Scan shortcut with a stand-in camera and barcode reader seeing a game's code, connecting with its one-time key and leaving no `?scan`; with the server gone, the app opening from its own copy on "Can't reach your game". Run against the loader before M5 (`LOADER_DIR`), 11 of the new checks fail, as they should. Screenshots in `tests/.out/loader/`.

Not in M5, and still later: the lookup service, so no scan is needed after a restart ("Reaching the game after a restart", below), and encrypting end to end.

#### M5 test

On the user's Android phone, with the game running and EDGEmobile's tunnel started. Ready since 2026-12-23: EDGEmobile and EDGEphone deployed again from main 34b3715 at the user's word, after the game folder's repair (it was emptied on 2026-12-20; nothing of EDGEmobile changed in the game for M5: the loader is on the web). Dashboard ref MB7, on the user's Current Tests page. About 10 minutes.

| # | Do | Expect |
|---|---|---|
| 1 | On the phone, hold the old EDGEmobile icon and remove it (Uninstall, or Remove from Home screen) | It is gone from the home screen |
| 2 | In the game, open EDGEmobile's Connect window, **Start**. Scan the QR code with the phone's camera app | Chrome opens the phone's home screen. A phone paired before gets in with no Allow (if it shows a pairing code, Allow it at the PC). At the top, the offer to install. **Look:** is the offer at the top of the screen, with the phone's dock still clear below it? |
| 3 | Tap **Not now**. Close the tab and scan the code again | The phone's home screen, with no offer |
| 4 | In Chrome's menu (⋮), **Install app** (or Add to Home screen), then Install | EDGEmobile's icon on the home screen. **Look:** does the icon fill its shape (the dark ground to the edge, EM in the middle), with no white circle round it? |
| 5 | Open the installed app | The phone's home screen, with no scan |
| 6 | Hold the icon | A menu with **Scan** |
| 7 | In the game, **Stop** the tunnel. Open the installed app | "Connecting to your game…", then "Can't reach your game" within a few seconds |
| 8 | In the game, **Start** again (a new address). Hold the icon, tap **Scan** and point the camera at the new code | The camera opens at once; then the phone's home screen, with no Allow |
| 9 | Turn on airplane mode and open the app | It still opens, on "Can't reach your game". Turn airplane mode off |

## M4: built

Built on 2026-12-26 (the user's go of 2026-12-26, on the plan of 2026-12-24). C1 had built the parts Chooms! needs: `mobile-app.json`, the app list with badges, the sandboxed frame, `/mobile.js` (`call`, `on`, `home`, `share`, the theme), the bridge, picture addresses. M4 makes them complete for other modders. EDGEmobile and EDGEphone go to 0.2.0.

| Part | What | Where |
|---|---|---|
| The home bar | A tap or a swipe up: home. A swipe sideways along it: the next app (to the left) or the previous (to the right), in home screen order, cycling; on the bar only, so it never clashes with an app that scrolls sideways. A mouse drag does the same in the game; the arrow keys on the bar too | `edgemobile/shell/phone.js` |
| Apps kept open | A frame per open app, up to three; going home or to another app keeps it running and as it was; past three, the one used longest ago closes. The shown one is `#appFrame`. Each open app gets its package's events (the server keeps a set per screen, `conn.openApps`) | `phone.js`, `index.html`, `mod.mjs`, `server/bridge.mjs` |
| Home screen pages | 16 places a page (four rows of four), the apps in order and Settings last; more pages swiped sideways (dragged with the mouse in the game), with a dot for each, shown only with two or more pages, in the game too | `phone.js`, `index.html` |
| Esc | Home first, from an app or Settings. In an app, `/mobile.js` passes Esc on unless the page keeps it (`preventDefault`). *Unverified:* whether the game's overlay lets Esc reach the phone window | `phone.js`, `mobile.js` |
| The rest of the library | `mobile.dial(number)` and `mobile.message(number, text)` (the phone's dialer or messages, filled in, from the whole page as the dock's buttons are; a real phone only), `mobile.open(appId)` (only the app on the screen may), the `visible` event (shown or put behind) | `edgemobile/shell/mobile.js` |
| The sample app | **Night City Now**: where V is (the top district in the player's language), the game's time, the day and the rain; a badge for each new district V enters, gone once the app is looked at; a postcard shared from a real phone. Its package has no window (`main` and `service` only) | `samples/night-city-now/` (not in the player zip) |
| The guide for modders | The manifest, where an app runs and what it may do, the library, the package's side, and the sample line by line | [docs/mobile-apps.md](mobile-apps.md), on the docs site |

The phone's styles were already served to apps (`/theme/*.css`, `/fonts/fonts.css`), so no new `/theme.css` was needed: the guide names them.

**Checked outside the game** (`node tests/all.mjs --offline`, 226 checks on 2026-12-26; the apps mode 188, 22 of them M4's): Night City Now's real package with the stand-in REDnode (its answer, its caller check, its badge reaching the phone, its news reaching the app while another app is open); in Chrome, the phone in the game with the sample and a test app (`tests/fixtures/m4-test/`, which reports the library's answers to a stand-in package): an app from its icon, swipes left and right cycling, two frames kept, a swipe up and a tap going home with the apps kept, an app opened again from its kept frame, the arrow keys, `open()` of an app installed and of one not, Esc, `dial` and `message` refused in the game with the reason, the `visible` event; with 20 places, two pages of 16, Settings last, two dots, a dot going to its page; past three apps, the oldest closed. Screenshots in `tests/.out/shots/m4-*.png`.

#### M4 test

In the game and on the user's Android phone. It needs Night City Now in the game as well as EDGEmobile 0.2.0, EDGEphone and Chooms!: they go through EDGEdeck's library (the owner's answer of 2026-12-26): the test zips `release/EDGEmobile-0.2.0-draft.zip`, `Chooms-0.2.0-draft.zip` and `NightCityNow-0.1.0-draft.zip` (built 2026-12-26 by `tools/release/zip.mjs --draft` and `sample --draft`), added to the library and deployed by EDGEdeck. `tools/deploy.ps1` is retired: the owner's rule of the same day keeps every script from writing into the game folder. **Deployed on 2026-12-28** (the user's go): the zips rebuilt that day from main dda1698, added to EDGEdeck's library and deployed one mod at a time, so nothing else waiting in the library went in with them; REDnode 0.105.3 in the game. Dashboard ref MB9 (until then MB8, shared with the next test); on the Current Tests page. About 15 minutes.

| # | Do | Expect |
|---|---|---|
| 1 | Start the game and load a save. Open EDGEphone (the phone in the game) | Night City Now's icon beside Chooms! and Settings |
| 2 | Open Night City Now | V's district, the game's time, the day and the rain; no Share button in the game |
| 3 | Drag the mouse to the left along the bar at the bottom | Chooms! takes the screen. **Look:** does the switch feel right, with nothing else moving? |
| 4 | Drag to the right along the bar | Night City Now again, as it was |
| 5 | Click the bar. Then open Chooms! | Home; then Chooms! exactly as it was left (the same post at the top), with no loading screen |
| 6 | In Chooms!, press Esc | Home (if Esc closes the overlay instead, the game keeps Esc: note it) |
| 7 | Drive V into another district, then look at the home screen | A badge 1 on Night City Now's icon. Open it: the new district, and the badge is gone |
| 8 | On the Android phone (connected as usual), open Night City Now | The same place and time, and **Share a postcard** |
| 9 | Tap **Share a postcard** and pick an app | The phone's share sheet, with a picture. **Look:** is the postcard readable: the district in red, the time in yellow? |
| 10 | Swipe with the thumb along the bar at the bottom, left and right; then up | The other app, back, then home. **Look:** does the swipe never scroll the app above it instead? |
| 11 | In Chooms! on the phone, scroll the feed and open a post | Chooms! works as before |

**Step 1 passed on 2026-12-29 by EDGEweb's run in the game** (the test builds of 2026-12-28, REDnode 0.105.3; handoff `MB9-M4-r1`): the home screen with Chooms!, Night City Now and Settings, and the game's district, time and date. Steps 2 to 7 wait for clicks by script inside EDGEphone's screen (an inner page; REDnode's tools, after 0.106.0) or for the owner; 8 to 11 need the owner's phone.

**Steps 2 to 7 passed on 2026-12-30 by EDGEweb's run in the game** (the same builds, REDnode 0.107.0, whose tools reach inside the phone's screen; handoff `MB9-M4-r1`): WATSON, 14:58, day 94, dry, no Share button; a drag left along the bar brought Chooms!, a drag right Night City Now back; the bar went home, and Chooms!, scrolled down before, came back at the same place within half a second with no loading screen; Esc went home; after a teleport from Watson to City Center, a badge 1 on Night City Now, which opened on CITY CENTER, and the badge went. Step 3's **Look** (how the switch feels) is a matter of taste and stays the owner's, with steps 8 to 11 on the phone. Seen by the way, unverified: with Night City Now open on the phone while its package was switched on, its page still showed REDnode's "is off" until it was opened again (its 10-second refresh should have replaced it; to check in the owner's run).

## The phone in V's hand: built (first version)

Built on 2026-12-26 (the user's go the same day), on the user's clips (Phases, "Phone clip"). A setting in EDGEmobile's window, **The phone in the game**: **On screen** (EDGEphone's window, as before) or **In V's hand**. In V's hand:

| Part | What | Where |
|---|---|---|
| The setting and the controls | **Show the phone**, then **Take out the phone** and **Put it away**, a status line from EDGEphone, and **The screen's place on the phone**: sliders for the place (mm, in the phone's own frame), the turn and the size, kept, with **Back to the measured place**. EDGEmobile keeps it all (`settings.phoneInGame`, `settings.handFace`) and tells EDGEphone through its service (`hand()`, `handStatus()`, the event `hand`) | `edgemobile/connect/`, `mod.mjs`, `service.mjs` |
| EDGEphone's mod (new) | Take out: `world.useWorkspot("player", { workspot: "edgephone\\workspots\\phone.workspot", entry: "phone_ws_v" })` with combat and the mouse view held (`blockAim`, `NoCombat`, `NoCameraControl`, as REDcode's EDGEanim pack plays V's clips); every 250 ms the item in `AttachmentSlots.WeaponRight`, and EDGEphone's page drawn on it with `world.surface` (no window named: the page). Put away: a jump to `phone_ws_v_out`, its 3.53 s, then `stopWorkspot`, and the surface cleared. A load while V holds it lets go. Back to On screen while held puts it away | `edgephone/mod.mjs` (EDGEphone now has `main`, and needs REDnode 0.98.1 and EDGEmobile 0.2.0) |
| The page in V's hand | The screen alone, filling the window (the shell at 0.852, centred), no red frame | `edgephone/window.html`, `window.js` |
| The first place | REDcode's measure of the display: centre (-0.0080, 0.0030, 0.0095) m, 0.5 mm out (offset X -0.0085), facing -X (`euler` [-90, 0, 0]: the picture faces its -Y unturned), reading towards -Y; 6.75 × 12.57 cm (the display's height; first 6.15 cm wide, the window's 352:720, which left a thin strip of the phone's own screen at each side: widened after the first run in the game, step 4) | `HAND_FACE` in `edgemobile/mod.mjs` |

Not yet, by REDnode: the screen on the phone takes no clicks (REDnode [#78](https://github.com/Edgemodders/REDnode/issues/78), filed 2026-12-26), so it is to look at only; and the phone is taken out from EDGEmobile's window, since a package cannot hear a key with the overlay closed (REDnode [#77](https://github.com/Edgemodders/REDnode/issues/77), filed the same day). **Unverified until the game:** that the page draws while EDGEphone's window is open but not drawn flat (the window must be open: pinned to the HUD); whether the place comes out turned or flipped (the item's frame against the mesh's); whether the item's entity follows the hand each frame with the clip (R67-1 found it does with a pistol); a man V has no clips.

**Checked outside the game** (`node tests/all.mjs --offline`, 243 checks; the boot mode's 17 new ones, with the stand-in logging REDnode's world calls): off at first with the measured place; Take out ignored while on screen; the choice kept and EDGEphone's page told; Take out playing `phone_ws_v` from the workspot with the three holds; no surface until the phone is in the hand, then the page drawn on it at the place; a new place drawn at once and kept, a bad one refused; the phone gone, the surface ended; Put it away as the jump, the stop, the clear, in that order; a workspot that does not start said in the window with nothing drawn; a load while held letting go; back to On screen putting it away; Back to the measured place; the calls answering EDGEphone only.

#### The phone in V's hand: test

In the game, with EDGEmobile 0.2.0's test zip (it carries `EDGEphone.archive`, which the game loads at its start) deployed through EDGEdeck and the game started after it. A woman V. About 10 minutes. **Deployed on 2026-12-28** with the M4 test's zips (above). Dashboard ref MB8. **Passed on 2026-12-29 by EDGEweb's runs** (below).

| # | Do | Expect |
|---|---|---|
| 1 | Load a save, V outdoors. F10: open EDGEphone and pin it to the HUD | The red phone on the HUD |
| 2 | In EDGEmobile's window, **The phone in the game**, **Show the phone**: **In V's hand** | EDGEphone's window shows the screen alone, with no red frame; the controls appear |
| 3 | **Take out the phone**, then close F10 | V takes a phone out; it shows in the right hand under a second in. **Look:** is EDGEphone's screen drawn on the phone, where its screen is, moving with the hand? |
| 4 | If it is turned, flipped, too big or off the screen: F10, open **The screen's place on the phone** and move the sliders until it sits on the phone's screen; close F10 to look | The screen moves as you slide. Tell me the line of numbers under the sliders |
| 5 | Watch the screen on the phone for a while | The clock and the screen change as on the window |
| 6 | Try to draw a weapon and to turn the view with the mouse | Neither while V holds the phone |
| 7 | F10, **Put it away**, close F10 | V puts the phone away; the screen goes with it; V can move, aim and look around again |
| 8 | **Take out the phone** again, then load a save | After the load V stands free, with no phone and no screen floating |
| 9 | **Show the phone**: **On screen** | EDGEphone's red phone, as before |

**First run, 2026-12-28, by EDGEweb's session in the game** (the 0.2.0 test build, REDnode 0.105.3, game 2.51; its handoff `MB8-Hand-r1` on the Current Tests page): steps 1 to 7 and 9 went as expected, so they count as passed under the owner's rule of the same day (EDGEweb's CLAUDE.md, "EDGEweb's runs pass tests"). Step 8 was not run, since it loads a save; it stays on the Current Tests page.

| # | Seen |
|---|---|
| 3 | V holds the phone in the right hand and EDGEphone's screen is drawn on it, turned with it; a thin strip of the phone's own screen showed at each side |
| 4 | At 67.5 mm wide instead of 61.5 it covers the phone's screen neatly: offset -0.0085, 0.0030, 0.0095 · euler -90, 0, 0 · size 0.0675 × 0.1257. Made the default (`HAND_FACE`) the same day; a saved place keeps its own until **Back to the measured place** |
| 5 | The clock on the phone went on with the game's, 13:31 to 13:36 |
| 6 | Neither the mouse view nor the weapon key did anything while V held it |
| 7 | V put it away, the screen with it, and turned and walked; aiming not tried |

So the screen shows in V's hand: REDnode #67's condition is met.

**Step 8, 2026-12-29, by EDGEweb's session in the game** (the same build): with the phone in V's hand, a save loaded; after it V stood free, with no phone and no screen, and walked. **All nine steps passed (by EDGEweb's run): the test is passed.** One thing to tidy, fixed the same day on main: EDGEmobile's window still said "following the phone failed: V is not in the world yet" after the load, and EDGEphone's log had it eight times. The load refused EDGEphone's calls before REDnode said V had left the world, and the looks at the hand, every 250 ms, piled up and failed after the phone was let go. Now one look runs at a time, a refusal "not in the world" lets go as V leaving, and a late answer says nothing (`tick` in `edgephone/mod.mjs`; one more check in the boot mode, 244 offline). Both changes went into the game on 2026-12-30 (a test build from main b2007fe, through EDGEdeck); still unchecked there: the new width, that fix, a man V (no clips).

## The phone in V's hand: a key and taps (built 2026-12-30)

Built on 2026-12-30 on the user's go and choices the same day, on REDnode #77 (`ui.hotkey`) and #78 (`world.surface({ input: true })`), both passed in the game in REDnode 0.105.0 on 2026-12-27. EDGEmobile and EDGEphone go to 0.2.1; EDGEphone needs REDnode 0.105.1 (the first released REDnode with `ui.hotkey`, `ui.takeMouse` and surface input; first written 0.104.0, which was never released, corrected 2026-12-31) and EDGEmobile 0.2.1.

| Part | What | Where |
|---|---|---|
| The key | `ui.hotkey('phone', { default: 'F6' })` (P until 0.2.2, 2026-12-31: the game's perks key, so a press did both; F6 is no key the game's input files name), changed in the Mod Manager. With **In V's hand** picked, it takes the phone out or puts it away, asking EDGEmobile as the window's buttons do (`handAsk`); on screen it does nothing. Its key, or why there is none, shows in **The phone in the game** (`handKey`) | `edgephone/mod.mjs`; `edgemobile/service.mjs`, `mod.mjs` (`handWant`, `handKeyReport`), `connect/` |
| Taps | The page is drawn with `input: true`. Once the phone is in V's hand, EDGEphone takes the mouse (`ui.takeMouse(true)`, the `solo` permission, now in its manifest): a cursor, and taps, drags and the wheel reach the page at the matching point. It gives the mouse back when the phone is put away (after the surface ends) or V leaves the world; REDnode gives it back by itself on a load, a menu, or the player's F10 or click away | `edgephone/mod.mjs`, `rednode-app.json` |
| Esc | While EDGEphone holds the mouse, REDnode does not pass the key on, so Esc on the phone's home screen puts it away. The shell, framed in EDGEphone's window, tells the page around it (`{ edgemobile: 1, op: 'esc-home' }`); EDGEphone's page passes in an Esc pressed outside the frame (`{ edgephone: 1, op: 'esc' }`) and forwards `esc-home` to its mod, which asks to put it away. Only that Esc was pressed crosses the frame | `edgemobile/shell/phone.js`, `edgephone/window.js` |
| No solo | The phone comes out to look at only, and the window says to allow EDGEphone's solo mode in the Mod Manager | `edgephone/mod.mjs` |
| A player who takes the mouse back | The phone stays out to look at; the key, or Esc on its home screen, puts it away | |

**Checked outside the game** (`node tests/all.mjs --offline`, 254 checks on 2026-12-30): in the boot mode, with a stand-in `ui` (`H.pressKey`, `H.mouseOk`, `H.giveBackMouse`), the key P shown in EDGEmobile's window; the key on screen doing nothing; the key in V's hand taking the phone out, the page drawn with input and the mouse taken; Esc on the home screen putting it away, the mouse given back after the surface ends; the player taking the mouse back, then away with nothing given back twice; the key twice; no solo, to look at only with the window saying why; a load giving the mouse back; the new calls answering EDGEphone only. In the apps mode, in Chrome, the phone framed by a `file:` page as in EDGEphone's window: Esc passed in on its home screen, and the phone tells the page.

**Unverified until the game:** that taps on the face reach the apps inside the phone's screen (they are frames inside EDGEphone's page; REDnode passes the player's own mouse into frames, its scripted clicks do not); that the solo mode that comes with the mouse, which hides other packages' windows, is fine while V holds the phone; whether the game uses P; that the keyboard reaches EDGEphone's page with the mouse taken (REDnode puts the package's newest window in front with the keyboard).

#### The phone in V's hand, key and taps: test

In the game, with EDGEmobile and EDGEphone 0.2.1's test zip deployed through EDGEdeck and the game started after it. **Deployed on 2026-12-31 at 07:03** by EDGEweb's session on the owner's yes (from main 059e518; REDnode 0.107.1), with Chooms! carrying step 15's fix (from c96a5a3). Dashboard ref MB10: the owner allows EDGEphone's solo mode, then EDGEweb runs the steps. A woman V. About 10 minutes. Before: in REDnode's Mod Manager, EDGEphone, allow **solo mode**, and switch **Night City Now** on (step 3 opens it); if EDGEmobile's window says there is no key for the phone (on the owner's PC F6 is the Mod Manager's own key), pick one in EDGEphone's details under "Keys EDGEphone listens for while you play", the row "Take out or put away the phone in V's hand" (not "Key ... Set a key", which is REDnode's key for opening EDGEphone's window; the owner's finding, 2026-12-31); in EDGEmobile's window, **Show the phone**: **In V's hand** (EDGEphone need not be pinned to the HUD; until 2026-12-31 this asked for the pin).

| # | Do | Expect |
|---|---|---|
| 1 | F10: in EDGEmobile's window, **The phone in the game** | "Key: F6 takes the phone out and puts it away" |
| 2 | Close F10. Load a save, V outdoors. Press F6 | V takes the phone out; its screen shows on it; under a second later a cursor appears |
| 3 | Tap an app's icon on the phone's screen (Night City Now) | It opens. **Look:** did the tap land where you clicked, on the phone in V's hand? |
| 4 | Drag sideways along the bar at the bottom of the phone's screen, then tap the bar | The next app, then home |
| 5 | Open Chooms! on the phone and scroll its feed with the wheel | The feed scrolls |
| 6 | Press Esc in the app, then Esc again on the home screen | Home, then V puts the phone away; the cursor goes |
| 7 | Press F6, wait for the cursor, then press F10 twice (the cursor goes), and press F6 | The phone stays out without the cursor, then V puts it away |
| 8 | In the Mod Manager, EDGEphone, withdraw **solo mode**. Close F10 and press F6 | The phone comes out with no cursor; EDGEmobile's window says to allow solo mode to tap its screen. Press F6: away. Allow solo again |
| 9 | Press F6, then load a save | After the load: no phone, no cursor, V moves and looks around |
| 10 | **Show the phone**: **On screen**. Press F6, then press it again | With REDnode 0.107.4: EDGEphone shows on screen with the cursor, then hides, as REDnode's app key does (`ui.toggleView`, the owner's wish, 2026-12-31). With an older REDnode: nothing happens |

**First run, 2026-12-31, by EDGEweb's session in the game** (0.2.1, REDnode 0.107.2, ManualSave-1609; the owner had allowed solo mode): **step 1 passed** ("Key: P takes the phone out and puts it away"), and **step 6's Esc passed** by a scripted Esc into EDGEphone's page (Night City Now to home, then V put the phone away). Taking out and putting away with the window's buttons worked, with the home screen filling the phone's display and the window saying "V holds the phone: tap its screen; Esc on the home screen puts it away". Steps 2 to 5 and 7 to 10 (P, the cursor, the taps) need the owner's own keyboard and mouse with the game in front: a scripted P reaches only the game, and EDGEphone takes the mouse only when the game comes to the front. Found:

| # | Found | Done |
|---|---|---|
| 1 | **P is the game's own key for the Character screen (perks)**: the Mod Manager says a press does both, so a player's P may take the phone out and open the perks at once | For the owner to choose: keep P (the player can change it) or another default |
| 2 | EDGEmobile switched off and on while EDGEphone is open: the phone stays on "Not connected..." until EDGEphone is closed and opened. The new screen's address differs from the old only after the `#`, and a frame given such an address moves within its page, keeping the old session | Fixed on main: the frame is emptied first, so the screen loads afresh (`edgephone/window.js`); unverified until the next run in the game (EDGEphone's window has no offline check) |
| 3 | With **In V's hand** picked, EDGEphone pinned and the phone put away, its bare screen stood on the HUD over the game | Fixed on main: nothing shows while the phone is put away (`.in-hand.away`); unverified until the next run |
| 4 | **Take out the phone** pressed with a game menu open: "V takes the phone out", and back in the world V's hand was empty | Fixed on main: with no phone in V's hand 4 s after taking it out, EDGEphone stops the workspot, lets go, says why and the choice goes back to away (`HAND_WAIT_MS`; one more check in the boot mode, 48) |
| 5 | Night City Now was switched off, so step 3 could not open it | "Before" now says to switch it on |

**Second run, 2026-12-31** (EDGEweb, 0.2.2 from da4f339 with the F6 key, REDnode 0.107.2): findings 2 and 3 are mended (the screen came back by itself under 7 s after EDGEmobile was switched off and on; nothing on the HUD while the phone is away). Finding 4 was not: with the pause menu open, Take out waited, and V took the phone out the moment the menu closed (the workspot paused with the game, and the looks at the hand waited with it). **Mended on main (3374a3d):** Take out with a game menu, the pause menu, a scene or photo mode open is refused and said so, and the 4 s give-up runs on a timer of its own; also the key told again when EDGEmobile restarts (its window said "No key for the phone yet" until EDGEphone restarted), and the key problem's missing full stop (2 checks; 290 offline). **F6 on this PC:** the owner had given F6 to REDnode's Mod Manager, so EDGEphone got no key ("F6 is already the key of Mod Manager"); a setting of that PC only, F6 stays the default, and the owner picks the key for MB10. Chooms! switched off keeps its icon on the phone's home screen: meant so (an installed app shows, and says its package is off when opened).

**The owner's run of steps 2 to 10, 2026-12-31** (0.2.2 from da4f339, REDnode 0.107.2, the phone's key set to ";" on that PC): "Steps 2-9 seemed to work." **Steps 2, 4 to 9 passed**; step 3 worked but its **Look failed**: taps on Settings and the icons did not land precisely. Step 10 went as written (nothing happens), but the owner wants the key to show and hide EDGEphone on screen in that mode: a wish, which needs REDnode (a package cannot show or hide its own window today). The owner's findings:

| # | Found | Done |
|---|---|---|
| 1 | Taking the mouse (solo mode) leaves REDnode's tool layer, the launcher's tab and the Mod Manager, and a click outside the phone shows the whole overlay; solo was made to clear clutter for tools like EDGEbuilder, not for an immersive app | The owner wants a REDnode **Immersive mode** showing only the asking app, nothing else, until cancelled. Agreed by the owner with REDnode and being built for REDnode 0.107.4 (REDnode's message, 2026-12-31): `ui.immersive(true/false)` takes the mouse itself (in place of `ui.takeMouse` and solo), shows only the package's windows, faces (input kept) and HUD widgets, a click outside does nothing, F10 ends it, and Esc ends it unless the page keeps Esc itself (a Keyboard Lock of EDGEphone's own); it needs an `immersive` permission in the manifest. **EDGEphone uses it on main (cecb729, 2026-12-31):** `immersive` in its permissions beside `solo`; `ui.immersive(true)` once the phone rests in the hold, falling back to `ui.takeMouse` with solo on an older REDnode or when immersive is not allowed (the window says which); `ui.immersive(false)` before the put-away clip; Esc kept on the page with the Keyboard Lock while drawn on the phone (3 checks; the stand-in REDnode acts as 0.107.3 unless told otherwise). The owner's other wish, a package showing and hiding its own window (for the key in On screen), is noted by REDnode for after |
| 2 | Taps did not land precisely (step 3's look) | EDGEweb checked the page: exact by script. Cause unknown; REDnode asked to log the point on the page. A test switch on main, **Show where taps land** (EDGEmobile's window, The screen's place on the phone): a ring where each press lands on the phone's screen |
| 3 | The page lagged behind the phone while it came out and went | Fixed on main (7b75740): drawn only once the phone rests in the hold (the take-out clip lasts 3.53 s), and cleared with the cursor before the put-away clip. The owner's idea for later: the phone's own screen texture could show EDGEphone's home screen, so no change-over is seen; and V's thumb could press the screen |
| 5 | EDGEphone blinked at its flat place during the put-away when pinned to the HUD (about 1 s before the phone was in hand, 1.5 s after it went) | Fixed on main: in V's hand the window shows nothing unless the page is drawn on the phone. The page draws on the phone unpinned too (EDGEweb's film), so the test no longer asks for the pin |

3 checks in the boot mode (292 offline).

**Third run, 2026-12-31 evening, by EDGEweb in the game** (0.2.2 from 00e9da6 with immersive mode and the key on screen, REDnode 0.107.4, deployed 19:13 on the owner's yes; the owner allowed EDGEphone's immersive mode): all it could reach by script went as expected. **Immersive:** with the phone in V's hand only the phone shows (and REDnode's small TEST mark while a test session runs); the launcher's tab and the other windows come back when it is put away. **Findings 3 and 5, filmed at 8 pictures a second:** EDGEphone's page appears only once the phone rests, about 3.8 s after the press, and is gone before the put-away clip moves; nothing beside the phone in any frame. **Finding 4:** with the pause menu open, Take out says to close the menu, and nothing happens after it closes. **The key's line** is back 5 s after EDGEmobile restarts, naming the row. **On screen:** the phone works (Hello, Ping, Street Log, Settings, both themes). Left for the owner: step 3's look with Show where taps land, and step 10's key on screen (a scripted key does not reach REDnode's key listener).

## Look

The look comes from the user's **Chooms! prototype** canvas, which uses the **Night City Mobile UI** design system. Its tokens are copied into `edgemobile/shell/theme/` (`tokens.css` and `nc.css`, the system's component styles).

| Token | Value | Use |
|---|---|---|
| Grounds | `--bg-000` `#05070b` to `--bg-300` `#151925` | Chrome, screens, panels, raised fills |
| Ink | `--ink` `#e3e6ee`, `--ink-dim` `#8a93a8` | Text, secondary text |
| Red | `--red` `#ff2a52` | The interface's voice: titles, primary buttons, the active tab |
| Cyan | `--cyan` `#19f3ff` | Interaction: selection, links, secondary buttons |
| Yellow | `--yellow` `#fcee0a` | Attention: badges, new items, the focus ring |
| Green | `--green` `#5dffa1` | Success, online |
| Type | Chakra Petch (display), Rajdhani (body), JetBrains Mono (data) | From Google Fonts |
| Shape | No rounded corners: one cut top-right corner per shape (`--cut-xs` 6 px to `--cut-lg` 20 px) | Buttons, panels, icons |

The fonts ship with EDGEmobile (from M3): `edgemobile/shell/fonts/`, woff2 in Latin and Latin Extended, with their SIL Open Font License files, so neither screen fetches from Google.

### C3 plan

*Agreed with the user on 2026-11-25.* People, corporations and gangs post by themselves through REDagent. Chooms! becomes 0.2.0; EDGEmobile and EDGEphone do not change. Text posts only: an image post's scene line is kept for C4.

| Part | How | AI |
|---|---|---|
| The cycle | Every N minutes (`everyMinutes`, default 10), only while V is in the world and not in a menu or a scene, and only once the save's story has been read. Who may post: the cast V has met and who are alive, the story figures V follows, Delamain once met, the corporations present in V's district, and one gang (below). The chances and `maxPerCheck` pick who posts | No |
| A post | One `agent.ask` per post, with `tools: false` (#54): the person's cards for the story points V has passed, their last 3 posts, the district, the game time, and "write one post as this person"; the answer is JSON (the text; for a post that would have an image, the scene line) | Yes |
| Comments | One question per comment, at most `maxCommentsPerCheck` (new, default 2). V first: people who follow V answer a new post or comment of V's within a minute or two, and a post's author answers V's comment on it; then NPCs on each other's posts | Yes |
| Likes | Counts grow over game time, faster for popular accounts, worked out | No |
| Follows and Choom Requests | Each cast member follows V once met; each sends a Choom Request at a story point named in `roster.json` (`request`), drafted for the user's review | No |
| The spoiler check | Words for each story point (names, places, events), built from the cards: a post naming a point V has not passed is thrown away and asked for again once. The prompt says plainly that nothing past V's points has happened. With #54's model choice, a cheap model reads each post as a second check | No, then a cheap model |
| Spending | `agent.ask` gives each answer's cost; Chooms! adds it up per real day and stops at `dailyCapUsd` ($2 since 2026-11-25, the owner's choice for now, to be tuned after play testing; $1 in the plan). REDagent's own daily limit per mod ($0.25 by default in REDagent 0.4.5; $2.00 in REDagent 0.4.6, built 2026-11-25 at the owner's ask, so players are not stopped after a short while) caps Chooms! too; the window says where to raise it | No |
| Corporations' cards | About 12 for the 6 corporations, for the user's review | Content |
| The settings window | **Post now** (for testing); a log of the last posts and comments with their costs; today's spending against the cap; a line saying why nothing posts (REDagent not allowed, the cap reached, V not in the world) | No |

**Gangs** (the user's addition, 2026-11-25). A new account kind, `gang`, for the major gangs only: Maelstrom, Tyger Claws, Valentinos, 6th Street, Voodoo Boys, Animals, Moxes, Wraiths, Scavengers, the Barghest (Phantom Liberty) and the Aldecaldos. Kang Tao stays a corporation. Their districts are checked against the game's data with REDcode before they are written in.

| Rule | |
|---|---|
| When | At most one gang post per cycle, from its own chance (`gangChance`, new, low by default), so most cycles have none. When it triggers, one gang that operates in V's current district posts; off their turf a gang never posts |
| What | No Choom Requests and no DMs. V may follow a gang to see its profile; its posts still come only on its turf |
| Cards | About 30, for the user's review: a start card (their voice and turf), and the story points that touch them (Maelstrom after The Pickup, either way the deal with Royce went; the Voodoo Boys after Placide and Alt; the Valentinos after Jackie's death; the Animals after Sasquatch; the Barghest at Phantom Liberty's points) |
| Incidents | When V fights a gang, Chooms! notes it: the gang, the district, the game time, how many V downed or killed. For a few game days the gang's chance goes up and its post question carries the incident, so it may call V out. An incident keeps its game time, so an older save drops it, as posts are |
| How Chooms! hears of a fight | The game's own events, never polling (the user's rule, 2026-11-25): the change of V's combat state, and an NPC's death or defeat with the NPC's affiliation (its character record's, such as `Factions.Maelstrom`). The user has done it in redscript. REDnode's session answered on 2026-11-25: not today (`game.on` carries REDnode's own events and fact changes, `world.on` only the entities' lifecycle; combat state and affiliation can be read through `api` only when asked, which would be polling), and asked for a `request` issue, filed the same day as [REDnode #61](https://github.com/Edgemodders/REDnode/issues/61): `combat` with `{ inCombat }`, `npcDowned` with `{ entity, record, affiliation (the record id, such as "Factions.Maelstrom"), killed, byPlayer, district }`, built (unverified) as a redscript wrap on the game's own handlers after a short spike on its side. Gang posts work without them; incidents wait for them. Built in REDnode 0.73.0 on 2026-11-25 (`combat` with `{ inCombat }`, `npcDowned` with `{ entity, record, affiliation, killed, by, byPlayer }`; no `district`, which Chooms! reads itself), released in REDnode 0.73.1 the same day (with `combat` sent only when it changes), and used by Chooms! the same day ([C3: built](#c3-built-the-code-2026-11-25)) |

**REDnode #54** (more context, no tools, a choice of model in `agent.ask`): built on 2026-11-25 in REDnode 0.72.0 with REDagent 0.4.5 (on their main, not released, not yet tested in the game): the context sent whole up to 65,536 characters (`AGENT_CONTEXT_LIMIT`; more is refused, never cut), the question up to 20,000 (`AGENT_PROMPT_LIMIT`), `tools: false` (no tools, one turn), `model` `sonnet` (the default), `opus` or `haiku`. Older versions ignore `tools` and `model`, so Chooms! 0.2.0 requires REDnode 0.72.0. C3 is built on it: `tools: false` for every question, its context limit in place of a check of Chooms!'s own, and a cheap model for the second spoiler check.

**The order:**

| # | Step |
|---|---|
| 1 | The content, for the user's review: the gangs' districts (from the game's data) and cards, the corporations' cards, the Choom Request points |
| 2 | The code: the cycle, posts, comments with V first, likes, follows and Choom Requests, the spoiler check, spending and the cap, gangs, the settings window; incidents once REDnode has the events. Offline checks in `tests/` with a stand-in REDagent giving set answers: who is picked, the spoiler check, the cap, V answered first, Choom Requests at their points, gangs only on their turf and one per cycle, an older save dropping posts and incidents |
| 3 | The user's test in the game on the PC, with REDnode #54: a fast cycle; posts in character, nothing past V's story, a reply to V's comment, the costs in the log, the cap stopping it, a gang post on its turf |

### C3: the content (drafted 2026-11-25)

Step 1 of the [C3 plan](#c3-plan), drafted for the user's review: the gangs, the corporations' and gangs' cards, and the Choom Request points. Also in the user's document [Chooms! knowledge cards](https://claude.ai/artifact/D1ZqR2v3PiaD4uE774kyfv); the files are the source.

| Part | What |
|---|---|
| The gangs | 11 accounts of the new kind `gang` in `roster.json`, each with its `districts` and `affiliations` (the game's `Factions` records, with the android ones for Maelstrom, 6th Street, the Wraiths and the Scavengers, so a fight with their androids counts). Districts from the game's own table (TweakDB, each top district's `gangs`): Watson Maelstrom; Westbrook the Mox and the Tyger Claws; Heywood the Valentinos; Santo Domingo 6th Street; Pacifica the Voodoo Boys and the Animals; the Badlands the Aldecaldos; Dogtown the Barghest. City Center has none |
| Added from the world | Not in that table, so for the review: the Tyger Claws and the Mox in Watson too (Kabuki, Little China, Lizzie's); the Wraiths in the Badlands; the Scavengers in Watson, Heywood and Santo Domingo |
| Cards | 30 for the gangs (Maelstrom 2, Tyger Claws 4, the Mox 3, Valentinos 3, 6th Street 2, Voodoo Boys 3, Animals 2, Aldecaldos 4, Wraiths 2, Scavengers 2, Barghest 3) and 9 for the corporations (Arasaka 3, Militech 2, Kang Tao, Biotechnica, Petrochem and Trauma Team 1 each). 121 cards for 35 accounts; every account has a `start` card (checked offline) |
| One more story point | `panam-saul`: Riders on the Storm done (Panam and V get Saul back from the Wraiths), for the Aldecaldos' and the Wraiths' cards. 60 points in all |
| Choom Request points | `requestAt` in `roster.json`, for the review: Judy `judy-maiko`, Panam `panam-help`, Jackie `partners`, River `river-hunt`, Kerry `kerry-supreme`, Viktor `relic`, Misty `jackie-farewell`, Delamain `delamain-mind` |
| The code | Gangs act as corporations do where Chooms! tells people from organisations (`isOrg` in `store.mjs`): no person's settings, no dossier, no requests, no DMs. Search lists people, then corporations, then gangs |

Lines least certain, for the review: that the Animals meet V at the Grand Imperial Mall during the Voodoo Boys' quests (`animals`, `voodoo`); that the Wraiths hold Saul in Riders on the Storm (`wraiths`, `aldecaldos`, `panam-saul`); that Wakako's prologue job took Sandra Dorsett back from Scavengers in Watson (`scavengers`, `wakako-first`); that Jackie grew up around the Valentinos (`valentinos`, `start`); that some of El Capitan's gigs go against 6th Street (`sixthstreet`, `capitan-all`); the districts added from the world. One for the code step: the game names the Badlands' parts North Badlands and South Badlands as top districts of their own, so a Badlands account must match all three (*unverified* in the game).

**Checked outside the game:** 116 offline checks, all passed.

**Reviewed by the user on 2026-11-25 with no changes** (the gangs, the districts added from the world, the cards and the Choom Request points).

### C3: built (the code, 2026-11-25)

Step 2 of the [C3 plan](#c3-plan). Chooms! 0.2.0, which asks for the `agent` permission and needs REDnode 0.72.0 (with REDagent 0.4.5, for #54); EDGEmobile and EDGEphone do not change.

| Part | Where | How |
|---|---|---|
| The check | `mod.mjs` | Every `everyMinutes` (real minutes), the first a full interval after V arrives in the world. Only with Chooms! on, a save loaded, V in the world, its story read, and no menu, scene or photo mode open (`game.state()`). Changing the interval starts it again from then |
| Where V is | `mod.mjs`, `posts.mjs` | The district from the game's `PreventionSystem`, walked up to the top district by the records' enum names (TweakDB `Districts.*`), which do not change with the game's language. `Badlands`, `NorthBadlands` and `SouthBadlands` are all the Badlands; `Dogtown` and `Dogtown_Brooklyn` are Dogtown; Morro Rock and the Langley clinic are no district's. The part of the district (Little China) and the game's hour go into each question |
| Who posts | `posts.mjs`, `pick` | The cast V has met and who are alive and on, the story figures V follows, Delamain once met; the corporations of V's district; the gangs of V's district. Each person with `peopleChance`, each corporation with `corpChance`, and one gang at most, with `gangChance` (new, 10% by default); then at most `maxPerCheck`. An account that posted in the last three game hours waits |
| A post | `posts.mjs`, `post` | One `agent.ask` with `tools: false` and the post model (Sonnet by default). The context: the account (name, what it is, bio, districts), its cards for the points this save has passed (`cardsFor`), its last 3 posts, where and when, and for a person how they stand with V and V's pronouns (from the body). The question says nothing past the cards has happened, and that V comes up only as the cards allow. Corporations write in their public voice and know nothing of V; a gang writes as one of its crew. The answer is JSON (`{ text }`) |
| A photo's scene line | `posts.mjs` | The weights pick text, a selfie or an activity, as the design says, when the person's images allow one (for Delamain, text or his face: `face`). For a photo the question asks for the caption and `scene`, one line for the image model; the post keeps `kind`, `scene`, the place and the activity for C4. Until C4 the post shows as text |
| The spoiler words | `spoilers.mjs` | Each story point's words: the names inside the sentences of its cards and its note, and story.json's `words` (new, for names no card uses: the Relic, Yorinobu and Soulkiller at `heist`, Songbird at `pl-start`), less the words known from the start (every start card, every account's name, bio and districts). A save may not name a word of a point it has not passed unless a point it has passed names it too. An early save: 18 words today, such as Takemura, Maiko, Alt Cunningham, Peralez. Names that are public from the start (Johnny Silverhand, Saburo, Evelyn) cannot be caught by words, so the second check matters. story.json's `never` (2026-11-29): names from the endings that no story point reaches (Mikoshi, Cynosure), never sayable in any save |
| The second check | `posts.mjs` | With `secondCheck` on (new, the default), Haiku reads each answer with the notes of the points passed and of those not yet, and says whether it gives anything away. A post the words or Haiku throw away is asked for once more, told why; a second one thrown away means no post, and the log says why |
| Their mood now (the user's ask, 2026-11-29) | `cards.mjs`, `posts.mjs` | A person's cards go in the order the save passed their points (by the journal's game times, ties in the story's order), each with `when`, how long ago in game time ("yesterday", "3 weeks ago"). The question's mood rule: the last card's Feels and Posts set the tone, fully within a few days, softening over weeks, never contradicted (no jokes while Judy grieves Evelyn). With `secondCheck` on, Haiku also gets that mood and its `when`, and a post plainly against it (`offTone`) is thrown away and asked for again, as a spoiler is. Posts and comments both |
| Comments | `posts.mjs` | V first: a new post of V's is answered by one or two of the people who follow V, and V's comment on someone's post by its author (on V's own post, by the last who commented), within a minute or two, when V is free to be posted at. Then in each check, at most `maxCommentsPerCheck` (new, 2): people comment on the last game day's posts of those their cards name, and on V's if they follow V |
| Likes | `posts.mjs`, `grownLikes` | Worked out, never written: a post Chooms! or V wrote gathers likes over game time, most of them in the first game day, more for a bigger account (a person 3,000 followers, a story figure 8,000, a gang 20,000, a corporation 300,000; `fans` in roster.json can say otherwise), each post's share fixed by its id. V's count grows with how many follow V. The hand-written seed posts keep theirs |
| Follows and Choom Requests | `posts.mjs`, `social` | No AI. After each story read and in each check: every cast member and Delamain V has met follows V; the first whose `requestAt` the save has passed sends a Choom Request, one at a time. Stamped with the game time, so an older save takes them back |
| Spending | `posts.mjs`, `Ledger` | Each answer's cost (from `agent.ask`) is added to today's (the player's own day), kept in `posting.json` in the package's data folder with a log of the last 30 questions. At `dailyCapUsd` ($2 by default; settings saved before 0.2.0, when the cap did nothing, take the new default once) no new question is asked; a post already paid for still gets its second check |
| What stops it | `posts.mjs`, `problemOf` | REDnode's and REDagent's refusals by their words: not allowed yet, no REDagent, Chooms! paused in REDagent, REDagent's daily limit for Chooms!, any other error. Each ends the check and shows in the window until the next answer |
| The window | `settings/` | The Posting tab: a status line (why nothing posts, or when the next check is and where), the gang chance, the comments per check, the second check, and a **Today** panel: spending against the cap, **Post now** (anyone who may post where V is, or one of them), and the log with each question's cost |
| Older saves | `store.mjs` | Posts, comments, follows and requests that Chooms! wrote carry their game time, so loading an older save drops them, as it drops V's |
| Fights with gangs (built the same day, once REDnode 0.73.0 had [#61](https://github.com/Edgemodders/REDnode/issues/61)) | `mod.mjs`, `store.mjs`, `posts.mjs` | The game's own events, never polling: `npcDowned` for a person V or V's companion downed (`byPlayer`) whose affiliation is a gang's in `roster.json`, by its name or by its TweakDB id (`tweakdb.id`, as a release build may send only the id). People are counted by entity, so one defeated and then finished off is one person, killed. A gang's events within two game hours of its last make one fight, kept with its district (read once a minute at most) and its game time (`noteDowned`). The window's log names each fight when V leaves combat (`combat`), or at the next check. For three game days the gang's chance is three times `gangChance`, at least 30% (none if the chance is 0), that gang is the one of the district that posts, and its question carries `fightsWithV` (when, where, how many downed and killed), so it may call V out. An older save forgets what came after it. REDnode before 0.73.0 sends neither event, and Chooms! goes on without them, so Chooms! required 0.72.0 until 0.73.0 was in the game, then `>=0.73.0`, and `>=0.73.1` once REDnode 0.73.1 was released (2026-11-25; 0.73.0 never was) |
| Johnny (built 2026-11-29) | `roster.json`, `journal.mjs`, `store.mjs`, `posts.mjs`, `mod.mjs`, the app, `settings/` | Kind `engram` (`onlyV`), met once the save passes `game.point` (`relic`). Never among those who post (`candidates`). Each check, with `johnnyChance` (new, 25%), one comment at most (`johnnyComments`): under V's newest post of the last game day he has not spoken under, else under another such post in V's feed; with the same chance he answers a new post of V's. A comment of V's right after one of his is answered by him alone. His question: his voice (he talks to V only), his cards, his last 3 comments, `JOHNNY_RULE` (the past, the present, the future never), and the second check always, which also counts any hint at how the story ends as a leak. His comments are stored with `onlyV`; others' questions leave them out; they gather no likes and are not counted; the app shows them apart with no profile and no like; liking one is refused. **Post now** offers him ("a comment only V sees"). The People tab: his portrait only (beside his comments), and his on switch. His dossier: `portrait.png` only |

What the game credits to V (quickhacks, thrown objects, cars, non-lethal takedowns) is REDnode's own *unverified* list until its fight events test (REDnode's docs/world.md). Its first run (2026-11-25, REDnode 0.73.0, by the REDnode session) passed but for one step of its own; what it found that touches Chooms!: affiliations come as full names ("Factions.VoodooBoys"); a System Collapse target counts as downed by V; people placed in the world already down send `npcDowned` with `by` "none" after each load (Chooms! keeps to `byPlayer`); each load sends "left combat" once with no fight before it (Chooms! logs only fights with people downed since the last log, so nothing; REDnode 0.73.1 sends `combat` only when it changes). A check for both was added (158 offline checks). Chooms! needs nothing from 0.73.1, but requires it since it was released the same day (0.73.0 never was), with REDagent 0.4.6. What a post costs in the game is *unverified* until the test: REDagent adds its own briefing to each question.

**Checked outside the game:** 158 offline checks, all passed (42 new; the 9 for fights the same day): who may post in a district, one gang at most and never off its turf, the three Badlands, the gang chance, `maxPerCheck`; a post asked with no tools and Sonnet, with only the cards of the points passed; the word check and Haiku's throwing an answer away and asking once more, twice meaning no post; the words of an early save; a photo post's scene line; follows, Choom Requests one at a time at their points, taken back by an older save; V's post and V's comment answered first; NPCs' comments; likes; an older save dropping what Chooms! wrote; the cap; each refusal named; and through the running package with a stand-in REDagent: Post now with no REDagent and with one, the window's log and spending, V answered, Maelstrom posting in Watson and the Aldecaldos not, the cap, a menu holding it. Fights: a person defeated then killed counted once, the gang's chance raised to 30% and that gang posting, its question carrying the fight, a chance of 0 still none, forgotten after three game days and by an older save; in the package, two Tyger Claws downed by V and a companion (one sent by its TweakDB id) logged when combat ends, someone else's kill and a person of no gang not counted, and the Tyger Claws' next question carrying it.

**Logos from the game** (the user's ask, 2026-12-02). The gangs' and corporations' profile pictures are their logos as the game shows them (the scanner, the map's district info), read from the player's own game, so nothing from the game ships with Chooms! (CLAUDE.md: never commit game files or data extracted from them; the user chose this over shipping the logos or screenshots of them).

| Part | Where | How |
|---|---|---|
| Which logo | `roster.json`, `logos.mjs` | A corporation's `faction` (new: Arasaka, Militech, Kang Tao, Trauma Team) or a gang's first affiliation names a `Factions.*` record; its `iconPath` (read with REDnode's `tweakdb.get`) names a part of the game's `base\gameplay\gui\common\icons\gang_logos.inkatlas`, such as `logo_maelstrom`. All 11 gangs and those 4 corporations have one (checked with REDcode on 2026-12-02). Biotechnica's record names `None` and Petrochem has no record: they have drawn marks instead (below) |
| Reading it | `logos.mjs`, `png.mjs` | Through REDbridge (`kernel.bridge()`, the `bridge` permission, new in the manifest): `cr2w.toJson` reads the atlas (its first texture slot, the full size, 600 × 1400 with 200-pixel parts), `texture.toPng` decodes its texture to a file in the data folder, each part is cut out by its UV rectangle with a small PNG reader and writer of its own (the package has no image library) and kept as `logos/<id>.png`, with `logos/logos.json`. The decoded texture is deleted. A record whose `iconPath` is `None` is kept as having no logo; one not read (null) is tried again |
| When | `mod.mjs` | A second after the mod starts, each time V enters the world, and on **Read the logos again** in the settings window's Story tab, until every logo the game has is kept; then no more REDbridge calls. Without REDbridge, or before the player allows Chooms! to use it, the reason shows in the Story tab and the initials stay. REDbridge is optional: Chooms! does not list it in `requires`; the Mod Manager shows **Get REDbridge** under the bridge permission. Under Proton, REDbridge cannot decode textures yet (REDbridge's docs/linux.md), so Linux players keep the initials |
| What shows | `mod.mjs`, `author` | A picture in the dossiers (content/) first, then the game's logo, then the initials |
| Biotechnica and Petrochem | `tools/chooms/marks/`, `chooms/dossiers/<id>/portrait.webp` | Original marks drawn as SVG on 2026-12-02 from the user's examples (a green circle with a sprout of leaves; a frame with diagonal bands, black on yellow), not copies of a logo; written as 1024-pixel WebP dossier portraits, shipped like any dossier picture |
| The dossiers | `tools/chooms/dossiers.mjs` | A gang or corporation with a faction is checked off as "the game's own logo" (a `portrait.png` would still come first); the index shows "the game's logo" |

**Logos, checked outside the game (2026-12-02):** 5 more checks, 185 offline in all, all passed: the PNG reader with rows of every filter and a clipped crop; with no REDbridge at the start, and before the player allows it, the Story tab saying why and the initials staying; once allowed, each logo cut from its part of a stand-in atlas by its faction record, a record with `None` left out, one not read tried again; in the app Maelstrom and Arasaka showing their logos, the Tyger Claws' bundled picture coming first, Kang Tao (`None` in the test) keeping its initials; a second **Read the logos again** reading the record not read before, then asking REDbridge nothing more. The reader was also run on the game's real atlas, decoded by REDbridge into a scratch folder outside the repo: all 15 logos came out whole. That REDbridge's calls from Chooms! in the game work as REDcode's do is *unverified* until the test.

**Johnny, checked outside the game (2026-11-29):** 8 more checks, 180 offline in all, all passed: his cards from `relic` with `Says:` read as his mood; met, still never posting; his comment under V's own post, marked only V, asked with his rule and his own recent comments, and the second check even with it off; Judy's question on that post leaving it out, and no likes; V answering him and he alone answering back; his chance at 0 meaning silence; Mikoshi never sayable even with every point passed; a late save's journal meeting him at `relic`; and in the running package, Post now making him comment under V's post (shown apart, not counted), V's reply answered by him alone, his comment refused a like, no profile and no search result, and the settings window giving him a portrait only. How his comments read in the game is *unverified* until the test.

### C3 test

On the PC, in the game, with Chooms! 0.2.0 (requiring REDnode 0.73.1 or later). Deployed for the test on 2026-12-12 (main bdb156f), and again on 2026-12-23 (main 34b3715, with the dossier pictures of 2026-12-22) after the game folder's repair, at the user's word; REDagent is in REDnode's own folder, REDbridge not installed (step 17 gets it) (REDnode 0.102.1 in the game; nothing since 0.84.0 in REDnode's changelog touches what Chooms! calls: `game.state`, `game.onState`, `game.instance`, `game.on` for fights, `tweakdb`, `kernel.bridge`, REDagent); step 12 is the first fight on 2.51 (REDnode's fight events load but had not run a fight yet, the REDnode session, 2026-12-11). Step 12 can be run in the same session as REDnode's fight events test (REDnode's docs/world.md). A late save is best. About 30 minutes; it spends from the player's Anthropic key, up to the cap ($2 unless changed).

| # | Do | Expect |
|---|---|---|
| 1 | Start the game; allow Chooms! to ask the assistant if the launcher or the Mod Manager asks. Open Chooms!'s settings, **Posting** | The status line: "Waiting for V: load a save." |
| 2 | Load a save. In REDagent's **Mods** view, check that Chooms!'s daily limit is at least $2 (REDagent 0.4.6 sets $2 by itself; 0.4.5's default is $0.25); Chooms!'s own cap on the Posting tab is $2 | The status line names the next check and V's district |
| 3 | **Post now** with **Anyone** | A post within a minute; the log names who and its cost; **Spent today** goes up. The post shows in Chooms!. **Look:** is the post in character, about nothing past V's story? |
| 4 | **Post now** with three or four of the cast in turn | The log says if an answer was thrown away. **Look:** is each in their own voice, with nothing from later in the story? |
| 5 | In Chooms!, comment on one of those posts | Within two minutes the author answers V |
| 6 | Write a post of your own in Chooms! | Within two minutes one or two of the people who follow V answer it |
| 7 | In a district with gangs (Watson), pick a gang in the list and **Post now**. Then go somewhere with none (City Center) and look at the list | The gang posts; in City Center no gang is in the list. **Look:** does the gang's post sound like that gang? |
| 8 | Set the check to every 1 minute and play for 10 minutes | A few posts and comments come by themselves; none while a menu or a scene is open |
| 9 | Set the cap just above **Spent today** | Once it is reached, the status line says so and nothing more is asked |
| 10 | On a late save, look at the Choom Requests | One at a time in Chooms!, only from the cast whose point V has passed |
| 11 | Load an older save of the same playthrough | What Chooms! wrote after it is gone |
| 12 | In Watson, fight some Maelstrom (or Tyger Claws) and leave the fight. Then pick that gang and **Post now** | The log: "a fight with V in Watson: N of theirs downed, M killed". The gang's post may call out the merc who did it |
| 13 | On a save before Playing for Time, look at Post now's list and search Chooms! for "john" | Johnny is in neither |
| 14 | On a save past Playing for Time, write a post of your own. Then pick **Johnny Silverhand (a comment only V sees)** and **Post now** | A comment from Johnny under your post, in cyan italics, marked "Only you can see this", with no like button; the post's comment count leaves it out. **Look:** is it in his voice, talking to V, with nothing from later in the story? |
| 15 | Reply to Johnny under that post | Within two minutes Johnny answers, and no one else does. Tapping his name or picture opens nothing |
| 16 | Set his chance to 0% and play through a few checks | He says nothing |
| 17 | Open Chooms!'s settings, **Story**: the panel **Logos from your game**. If it says REDbridge is not installed, open REDnode's Mod Manager, pick Chooms!, press **Get REDbridge**; if it says Chooms! may not use it, allow it there. Then **Read the logos again** | "13 of 13 read from your game." (15 of 15 until 2026-12-31: the Scavengers and Kang Tao now have drawn marks, which are not read or counted) |
| 18 | In Chooms!, search with nothing typed and look at the gangs and corporations | Ten gangs and Arasaka, Militech and Trauma Team show the game's logos; Biotechnica, Petrochem, Kang Tao and the Scavengers their drawn marks. **Look:** are those the game's own logos, and the marks, sharp and not cut off? |
| 19 | Quit the game and start it again; open the Story tab | Still 13 of 13, with no REDbridge running for it (the Mod Manager shows REDbridge not running, unless another package uses it) |

**First run, 2026-12-30, by EDGEweb's session in the game, on the owner's word that evening to finish what does not need them** (Chooms! 0.2.0 from dda1698, REDagent 0.4.8, REDnode 0.107.0, game 2.51; handoff `MB6-C3-r1`; about $0.33 spent): **steps 2 to 14 and 16 passed** (by EDGEweb's run). Seen: Delamain's post at $0.0068; Viktor, Judy and Panam each in their own voice with no spoilers (Panam's "my Rache" a made-up car name); the author answering V's comment in 90 s; Delamain answering V's post; Maelstrom posting in Watson and no gang listed in City Center; posts at every 1-minute check and none while a menu was open (a scene not tried); the cap stopping at 0.203 of 0.20; Choom Requests one at a time; an older save dropping what came after it; a fight logged (4 downed, 3 killed) and Maelstrom posting about it; Johnny absent before Playing for Time, then in cyan italics, only V, no like, not counted; silent at 0%. **Step 15 failed:** V's reply reached Johnny only when it came right after his comment; with Judy's in between, Viktor and Kerry answered V's words to him ("Johnny? Don't know the name, V."). **Fixed the same day on main:** V's comment is to Johnny when V names him, when his is the latest comment by anyone else, or when V's comment before it there was to him; it is marked `toJohnny`, only Johnny answers it, and no one else is given it to read (`#toJohnny` in `posts.mjs`; 3 new checks in the apps mode). **Step 15 passed on 2026-12-31 by EDGEweb's run with the fix** (Chooms! from c96a5a3 through EDGEdeck, REDnode 0.107.1; AutoSave-0, 33 of 60 points; $0.083): two posts, three replies of V's to Johnny, none naming him; each time Johnny alone answered, in 1 to 2 minutes, including the case that failed (Judy and Misty commenting just before V's last words), and neither took up V's words to him; his name and picture open nothing. One of his answers was thrown away by the spoiler check and written again. **Step 1 passed on 2026-12-31** by EDGEweb's run at the game's start (REDnode 0.107.2): at the main menu with no save loaded, Chooms!'s window said "Waiting for V: load a save." So steps 1 to 16 have passed; 17 to 19 wait for the owner's REDbridge permission. **Steps 17 and 18, 2026-12-31** by EDGEweb's run (the owner had allowed REDbridge; ManualSave-1609, REDnode 0.107.2): **17 not as written**, "14 of 15 read from your game. The game has none for Scavengers." (the same after Read the logos again; read: Arasaka, Militech, Kang Tao, Trauma Team, Maelstrom, Tyger Claws, the Mox, Valentinos, 6th Street, Voodoo Boys, Animals, Aldecaldos, Wraiths, Barghest); **18 as expected but for the Scavengers**, who show the initials SC on dark yellow; the logos sharp and none cut off, but Kang Tao's is its wide wordmark, a thin unreadable line at about 32 px. For the owner to choose: the step says 14 of 15, or the Scavengers (and perhaps Kang Tao) get a drawn mark as Biotechnica and Petrochem have. **The owner chose drawn marks for both** (2026-12-31), **built the same day**: `tools/chooms/marks/scavengers.svg` (a scrap saw blade on rust) and `kangtao.svg` (a red seal with a K), written as the dossiers' portraits by `tools/chooms/marks/render.mjs`; an account with a bundled picture is no longer read from the game or counted (`LOGO_ROSTER` in `chooms/rednode/mod.mjs`; one more check in the apps mode, 193), so steps 17 and 19 now read 13 of 13. **Steps 17 to 19 passed on the marks build, 2026-12-31** (EDGEweb's run, Chooms! from c74cd4e, REDnode 0.107.2): "13 of 13 read from your game", also after Read the logos again; ten gangs, Arasaka, Militech and Trauma Team with the game's logos, Biotechnica, Kang Tao, Petrochem and the Scavengers with drawn marks, sharp, none cut off (looked at); and 13 of 13 at the next start with nothing pressed (REDbridge was running for other packages; that nothing starts it for Chooms! once every logo is kept is the offline check's). **All 19 steps passed by EDGEweb's runs: the C3 test is passed, and C3 is done (2026-12-31).** **Step 19 passed on 2026-12-31** by EDGEweb's run after a full restart: still 14 of 15, and no new reading in Chooms!'s log; but REDbridge had been started by another package beforehand, so this shows Chooms! did not read again, not that it works with no REDbridge running. **Step 1** was not seen (the settings were opened with a save loaded); EDGEweb looks at the next start. **Steps 17 to 19** wait for the owner to allow Chooms! REDbridge in the Mod Manager; then EDGEweb runs them.

Seen by the way (none stops a release; for later): after EDGEmobile is switched off and on, Chooms! inside EDGEphone keeps its old feed and every tap says "Not connected to your game." until EDGEphone is closed and opened (so for a while it showed posts an older save had dropped); EDGEmobile starts its tunnel when switched on with a phone paired (its own setting), and that start failed once ("did not connect to Cloudflare, or its address was not found, in time"); the district in the status line and the Post now list stay the old one until the next check (Watson while V was in the Badlands); the log names Viktor's request again after each load; seed data (Judy's request, Jackie's unread message) shows in a save where Jackie is dead, and the seed posts too: on 2026-12-31 Judy's "Night dive at Laguna Bend..." showed in a save where that dive has not happened (the very spoiler the check guards against), and Jackie's "Mama Welles made pozole..." after his death (the seed feed is not filtered by the save's story); with REDagent off, the reason shows only in the line at the top, far from Post now.

**Mended on main, 2027-01-02** (the owner's "proceed with the next steps"; 225 checks in the apps mode): the seed follows the save's story (`seedShows` and `pending` in `store.mjs`, checked when drawn, so an older save hides again): a hand-written post, comment or message shows only while the people in it are met and, for someone who has died, only if the seed dated it before their death (the earliest passed point in `game.dead`; Jackie's messages from before the heist stay as history, a history begun after it gets none of his); `needs` in `seed.json` holds a post back until its story points pass (Judy's dive, `judy-dive`); a seed Choom Request waits for its sender's `requestAt`, as C3's do; the hidden items are also kept out of what REDagent is told (a person's recent posts, a post's comments) and of the badge. The district is read again with the window's 30-second refresh (at most once a minute), so the status line and Post now's list follow V between checks. The reason REDagent cannot be asked also shows under Post now. Already mended before this: the feed inside EDGEphone after EDGEmobile restarts (d6a9f62, 2026-12-31; EDGEweb's second MB10 run saw the screen come back within 7 s). As meant: Viktor's request named again after a load, since loading a save from before it drops it, as everything dated after a save is dropped, and the next check sends it again. Not mended: the tunnel start that failed once (Cloudflare's side; not seen again).

### C4 plan

*Agreed with the owner on 2027-01-02* (two questions answered with the recommended options; the rest follows the C4 row in the phases table and "Images" above, agreed 2026-11-10). C3 already picks a photo's kind, place and activity and asks for its `scene` line; C4 turns that into the picture. Chooms! becomes 0.3.0; EDGEmobile and EDGEphone do not change (the app already shows a post's `image` through media addresses, from C1).

**The models: all three, compared** (the owner's choice). Since 2026-11-10 Google's docs recommend Nano Banana 3 for new projects and OpenAI lists GPT Image 2.6, so C4 builds three, picked by the **Image model** setting, each with the player's own key from REDnode's shared keys (`secrets.shared`, permissions `keys:gemini` and `keys:openai`):

| Setting | Model (from the providers' docs, 2027-01-02) | Reference images | Price, documented |
|---|---|---|---|
| Nano Banana 3 | `gemini-nano-banana-3`, Gemini API `generateContent`, the images as inline parts, a 1:1 1K image back | Several (the Pro takes up to 14) | About $0.034 a 1K image, plus about $0.0017 per input image (Google Cloud's pricing page; the Gemini API's own page did not list it yet: *unverified* there) |
| Nano Banana Pro | `gemini-3-pro-image`, the same call | Up to 14 | $0.134 a 1K or 2K image, plus $0.0011 per input image (Gemini API pricing); one forum report of higher real token counts: *unverified* |
| GPT Image 2.6 | `gpt-image-2.6-sunburst` (detailed; `-flare` is the fast one), `POST /v1/images/edits` with several `image` parts, `size` 1024x1024 | Several (16 by one forum post: *unverified*) | By tokens, $8 per million image input and $30 per million image output; no per-image figure published |

The cost of each picture is worked out from the token counts the answer reports, at the prices in a small table in the code (with the date they were read), not guessed. Which is the default is decided after the comparison below, from the owner's look.

**One cap for text and images** (the owner's choice): a picture's cost goes in the same `Ledger` as the posts, against Chooms!'s daily cap ($2 by default). At about $0.04 to $0.14 a picture, the cap holds roughly 15 to 50 photos a day if nothing else is spent. A photo post that would pass the cap, or whose picture fails, posts as text with its caption (the scene line is kept, as now).

| Part | What |
|---|---|
| `chooms/rednode/images.mjs` | One function per model: the prompt from a template with the `scene` line, the person's images (the portrait for a selfie; the portrait and the body image for an activity; Delamain's portrait alone, `faceOnly`), the place image; the answer's image bytes and its cost. Refusals and errors as reasons a player can read ("Google refused the picture: ..."), never a key in a log |
| The post cycle (`posts.mjs`) | After the caption passes its checks, the picture is asked for; the post waits for it (a minute at most) and shows with it, or as text if it fails. One picture at a time |
| The cache | Each picture in the data folder, `images/<playthrough>/<post>.<ext>`, as the model returns it (a 1024-pixel square: the "1080 × 1080" of the phases table becomes the models' 1K), dropped with its post when an older save drops the post. Served to the app through the media addresses C1 built |
| Settings | **Image model** (the three) in General; **Post images** per person (built in C1) stays the switch; the Keys part says whether the chosen model's key is set and where to set it, and that the person's images and the scene line go to Google or OpenAI with each picture |
| The comparison | `tools/chooms/compare-images.mjs`: the same 6 photo posts (3 people, selfies and activities, from the bundled dossiers) through all three models, written to a page side by side with each picture's cost, for the owner's look: which keeps each person looking like themselves. It spends real money (about $1 to $2 a run) with the owner's keys, so it runs only on the owner's word |
| Tests | A stand-in for each provider in `tests/rednode-stub.mjs` (no network, no key): the request's shape (model, images, size), a picture in the cache and on the post, its cost in the ledger, the cap turning photos to text, a refusal and a timeout posting text, the cache dropped with an older save |

**The C4 test** (hand, in the game and on the phone, written when C4 is built): a photo post from each model with Post now; the picture in the feed in the game and on the phone; a person with no images posting text; the cap reached turning photos into text; **Look:** does each person look like themselves?

### C4: built (the code, 2027-01-02)

Chooms! 0.3.0, the same day as the plan. 235 checks in the apps mode (10 new), 56 in boot. Nothing has been sent to Google or OpenAI yet: every check runs against a stand-in on this PC.

| Part | Where | What |
|---|---|---|
| The three models | `chooms/rednode/images.mjs` | `makePicture`: the prompt from a template per kind (selfie: the face, then the place; activity: the face, the body, the place; Delamain's face: the portrait alone), the images read from the data folder (PNG, JPEG or WebP), Gemini's `generateContent` with `inline_data` parts and `imageConfig` 1:1 1K, or OpenAI's `images/edits` with `image[]` parts and `size` 1024x1024, a 90-second limit. The cost from the answer's token counts at `MODELS`' prices. Refusals as words a player reads (`PictureError`: a refused key, a blocked picture, out of credit, no key, an image not set), never holding the key |
| The cycle | `posts.mjs`, `post` | After the caption passes its checks, `picture()` (passed in by mod.mjs) makes the picture; its cost goes in the same ledger, against the same cap; the log marks a post with a picture. A cap the caption reached, or a failed picture, posts the caption as text, and the log says why |
| The package | `mod.mjs` | `picture`: the person's images from the settings, the key from `secrets.shared` (never `askShared` in a check, so no window opens while the player plays), the picture written to `images/<playthrough>/` and given to the post as a media file. `sweepImages` removes the pictures of posts an older save dropped. The **Image model** setting (`imageModel`, Nano Banana 3 by default until the comparison), and the window's key line (`image-key`) with **Set the key** (`image-key-ask`, REDnode's Key request window, with a reason saying what each picture sends) |
| The manifest | `rednode-app.json` | 0.3.0; permissions `keys:gemini` and `keys:openai`; the description names the photos' keys |
| The settings window | `settings/window.html`, `window.js` | In the AI panel: **Model for photos**, the key line and **Set the key**, and a line on what each picture sends to Google or OpenAI and what it costs (the old "Photos come in a later version" went) |
| The comparison | `tools/chooms/compare-images.mjs`, `keys.mjs` (REDnode's, copied as it is) | Six posts from the dossiers (Judy's selfie and activity, Panam's, Vik's activity, Delamain's face) through each model whose key is set, to `tests/.out/compare/index.html` side by side with each picture's cost and time. Without `--yes` it sends nothing and reads no key (only whether each is set); with `--yes` it spends real money, so it runs only on the owner's word. Run on this PC with no `--yes` on 2027-01-02: both keys are set |
| Tests | `tests/run.mjs`, `rednode-stub.mjs` | A stand-in for both providers on this PC (`CHOOMS_GEMINI_URL`, `CHOOMS_OPENAI_URL`, the tests only); `secrets` in the stand-in rednode (the permission checked against the manifest, `H.keys`, `H.keyAsks`). Driven directly: each model's request (its address, the key's header, the images in order and their types, the size), its cost from the tokens, five refusals; in the cycle, the picture on the post with its cost in the ledger, a refusal and the cap posting text. Through the package: the window's key line and Set the key; Judy's photo post with its picture shown on the phone; an older save dropping it with its file |

**The comparison ran on 2027-01-02 at the owner's yes** (MB11 step 1; `tests/.out/compare/`, not committed): 18 asked, 17 pictures, $1.489 in all. The requests worked as written against the real services: both Google models answered with JPEG, GPT Image with PNG. Costs by the answers' tokens: Nano Banana 3 $0.036 to $0.039 a picture, 8 to 22 s; Nano Banana Pro $0.146 to $0.161, 11 to 15 s; GPT Image 2.6 $0.047 to $0.082, 16 to 46 s. OpenAI's safety system refused one (Judy's selfie: "rejected by the safety system"), which Chooms! turns into a text post as planned. Seen by this session, for the owner's look: all three keep Judy, Panam and Vik recognisable, with their clothes and the places; the Google pictures stay closest to the game's look; GPT's Panam looks softer and younger; Delamain's face came out gold in all three (the scene line asked for it) but lost his cab screen's blue. **Next:** the owner's pick of the default (MB11 step 2), then the C4 test in the game.

## Phases

Each phase ends with a test by the user, on a real phone where it applies, before the next starts.

| Phase | What | Status |
|---|---|---|
| M0 Repo and design | The repo's scaffolding and this page | Done 2026-10-29 |
| M1 Tunnel spike | Fetch and check `cloudflared`, start a quick tunnel to a server in a REDnode mod, open a page on a real phone, a WebSocket both ways and its delay. Tested on the user's Android phone; iPhones stay *unverified* until someone tests one. Also: the loader (option D) installed on a real phone, showing the PC's page full screen in a frame, with the camera and a `tel:` link from inside it; reusing a running tunnel after a mod restart; `cloudflared` ending with the game; a REDnode page window reaching `127.0.0.1` | Done 2026-10-29: built, tested on Android, four fixes, retested ([M1 test](#m1-test)) |
| M2 Onboarding | The Connect window: the first fetch, the QR code, the pairing code with Allow and Deny, phones that prove themselves by signature, Paired phones with Disconnect, reconnecting by scan after a restart, the loader at its own address | Done 2026-10-29: built, tested on Android ([M2 test](#m2-test)) |
| M3 The OS | The shell on both screens: the home screen (status line, clock, app grid, dock), the dock on the real phone, the phone in the game (a borderless red frame, Pin to HUD), the two themes, the fonts shipped | Done 2026-10-30: built, tested in the game and on Android, with EDGEphone as its own app ([EDGEphone](#edgephone-the-phone-as-its-own-app), [0.0.7](#007-rednodes-world-flag-and-the-games-text)) |
| M4 Mobile apps | `mobile-app.json`, finding apps, icons and badges, opening, swiping between apps, the home bar, sandboxed frames, the `mobile` library, a sample app and a modder's guide | Built 2026-12-26 ([M4: built](#m4-built), EDGEmobile and EDGEphone 0.2.0): the C1 parts, then the home bar, apps kept open, home screen pages, Esc, `dial`, `message`, `open` and `visible`, the sample app Night City Now and the guide ([Mobile apps](mobile-apps.md)); 22 new checks. The [M4 test](#m4-test): steps 1 to 7 passed by EDGEweb's runs in the game (2026-12-29 and 30); step 3's look and steps 8 to 11 on the phone are the owner's, next |
| M5 Install on the phone | The loader as a PWA: manifest, service worker, icons, the Scan button, offline screen, and its own origin | Built 2026-12-21 ([M5: built](#m5-built)): most came with M1 and M2; added the adaptive icon, the iPhone icon and hint, **Scan the code** on the icon, Not now kept, the `loader` checks (18). The [M5 test](#m5-test) on Android is next, after the game folder's repair |
| M6 Chooms! | C1 to C5 in [Chooms!](#chooms), built before M4's general parts (the user's choice, 2026-10-30) | C1 done 2026-11-10: built, tested in the game and on Android, two rounds of fixes ([C1: built](#c1-built)). C2 under way: the spike done 2026-11-14 ([C2 spike](#c2-spike-what-the-journal-holds)), the code parts built 2026-11-16 and passed in the game on 2026-11-21 ([C2: built](#c2-built-the-code-parts)). Also built 2026-11-21: the dossiers for the bundled pictures, and Share on a real phone (passed on Android the same day). The knowledge cards drafted 2026-11-21 for the main cast, the fixers, Delamain, Hanako and Kurt Hansen ([C2: the knowledge cards](#c2-the-knowledge-cards-drafted-2026-11-21)), reviewed by the user and tested in the game the same day: **C2 done 2026-11-21**. C3 plan agreed 2026-11-25 ([C3 plan](#c3-plan)): people, corporations and gangs posting through REDagent. The content drafted and reviewed by the user the same day; the code built the same day, 149 offline checks passed ([C3: built](#c3-built-the-code-2026-11-25)). Johnny Silverhand added 2026-11-29: comments only V sees, from `relic`; 180 offline checks passed. The gangs' and corporations' logos read from the player's game through REDbridge, and drawn marks for Biotechnica and Petrochem, added 2026-12-02 ([Logos from the game](#c3-built-the-code-2026-11-25)); 185 offline checks passed. The [C3 test](#c3-test) passed on 2026-12-31 by EDGEweb's runs (all 19 steps; Johnny's replies fixed and run again): **C3 done 2026-12-31**. C4 (images) and C5 (DMs) are next, beside the platform's release |
| Docs The wiki and the guides | EDGEmobile's and EDGEphone's wiki sections in EDGEweb (thorough; EDGEphone's with quickstarts, coding examples and a tutorial with screenshots), Chooms!'s pages, M4's modders' guide on this site; marked not released yet until the launch ([Docs plan](#docs-plan)) | Planned 2026-11-22, after M4. EDGEmobile's and EDGEphone's sections written 2026-12-31 and brought to 0.2.2 on 2027-01-01, with tested sample apps for the quickstarts and the tutorial; the shared pages written 2027-01-01; M4's guide ([Mobile apps](mobile-apps.md)) with M4. The screenshots are the user's. Chooms!'s pages come with its release |
| Phone clip | V's first-person animation of taking out a phone and looking at it, for the phone in the game: being made by the user in the REDcode session (REDcode [#40](https://github.com/Edgemodders/REDcode/issues/40), a first-person camera layer, and [#41](https://github.com/Edgemodders/REDcode/issues/41), a prop track; filed 2026-11-30 from the REDnode session). Part of the launch (the user, 2026-12-02). A REDnode call or helper will play the workspot (the user's plan). The phone in V's hand shows EDGEphone's screen on the prop's screen face, as part of the phone: asked of REDnode as [#67](https://github.com/Edgemodders/REDnode/issues/67) (2026-12-02), an investigation first, with three routes to look at (the game's world UI, a material's dynamic texture, or a quad projected in the overlay). REDnode's research plan for it (static reading, then a spike of the overlay route, then one of the world UI or the material) is in REDnode's docs/overlay.md. The overlay route (route C), where V's thumb cannot cover the screen, is enough for the first release (the user's reply on EDGEweb's Overnight Results page, 2026-12-04); routes A and B stay a later improvement. The user confirmed it on 2026-12-08, answering REDcode: the overlay warped to the screen first to see how it looks, then a real texture only if needed (relayed by EDGEweb). R67-1 passed in the game on 2026-12-05 with REDnode 0.87.1: `world.surface({ window, entity, offset, euler, size, fov, flat })` (experimental) draws a package's window on a rectangle in an entity's frame, such as the item in `AttachmentSlots.WeaponRight` (the clip's `Items.crowd_cellphone`), every frame in perspective; `world.clearSurface(window)` ends it, as does the package stopping. Nothing in the game covers it (V's thumb included), no game lighting reaches it, and it is a picture only. The phone's screen face, measured by REDcode from the game's files on 2026-12-08 (REDcode's animation-timeline.md, c511007; relayed by EDGEweb): on `int_accessories_001__cellphone.mesh` (the mesh `Items.crowd_cellphone` shows), submesh 1, material `display`, a flat face on the phone's -X side, 6.95 cm wide by 12.57 cm tall, centre at (-0.0080, 0.0030, 0.0095) m in mesh space (game axes); it faces -X, its top is toward +Z and it reads toward -Y (corners: top left -0.0080, 0.0377, 0.0723; top right -0.0080, -0.0318, 0.0723; bottom left -0.0080, 0.0376, -0.0534; bottom right -0.0080, -0.0318, -0.0533). Unverified: that mesh space is the held item's frame (the mesh is bound to `base\items\prop_base_skeleton.rig`, whose base bone is turned), so the first try may come out turned or flipped; the `euler` from these corners, and a first-person `fov` (the value used on 12-05 was not recorded), are worked out in the game. How EDGEphone plays it, and which zip carries its archive, are decided once the clip is ready | REDcode's tools for it (#40, the first-person camera layer, and #41, the prop track) released in REDcode 0.10.19 on 2026-12-17, tested in the game by the user. **The clips made by the user (2026-12-26)**: `phone_ws_v` (taking the phone out, 3.53 s, the phone into `AttachmentSlots.WeaponRight` at 0.83 s, then `phone_ws_v_loop` holding it) and `phone_ws_v_out` (putting it away, the phone gone at 2.7 s, then `phone_ws_v_out_loop` standing still), on V's woman's skeleton, made in REDcode in the test project PhoneProbe. Copied the same day to a WolvenKit project of their own outside the repo, `Projects\EDGEphone` (`edgephone\anims\...`, with REDcode's records), and packed with a workspot that plays them into `edgephone/archive/EDGEphone.archive` by `tools/edgephone/build-archive.mjs` (REDbridge on the developer's PC; REDnode's `writeWorkspot` recipe; entries `phone_ws_v` 108, `phone_ws_v_loop` 110, `phone_ws_v_out` 112, `phone_ws_v_out_loop` 114). The packed archive is committed, a narrow exception to "no game data in git" (the user's choice, 2026-12-26): the release workflow builds the zip on GitHub. The zip puts it in `archive\pc\mod\`. Players need no REDbridge. A man V has no clips yet. The user's choice for how it is used: a setting in EDGEmobile's window, the phone on screen (as now) or in V's hand with the clips. **Built the same day** ([The phone in V's hand](#the-phone-in-vs-hand-built-first-version)): EDGEphone plays them and draws its screen on the phone with `world.surface`, view only (REDnode #78) and taken out from EDGEmobile's window (REDnode #77); its test passed in the game on 2026-12-29 ([test](#the-phone-in-vs-hand-test)), and REDnode #67 closed. **A key and taps built on 2026-12-30** (0.2.1; F6 and immersive mode in 0.2.2): passed in the game by EDGEweb's runs but for step 3's look and step 10, the owner's ([test](#the-phone-in-vs-hand-key-and-taps-test)) |
| Release | The zip, `requires` for REDnode, the Nexus page, the changelog | **The platform first** (the user's choice, 2026-12-18): EDGEmobile and EDGEphone's first release comes after M5, M4, V's phone clip in EDGEphone, their docs, EDGEmobile's Nexus page (the platform only) and the user's go, waiting on nothing in Chooms!. Chooms! is released later on GitHub only, with no Nexus page: it needs paid services, and the owner's rule of 2026-12-17 keeps every paid service off Nexus (REDnode's `tools/release/nexus-words.mjs`; EDGEmobile's release workflow runs a copy on its Nexus files). This replaces the one launch below. Built 2026-11-10, not run as a release yet. *Replaced 2026-12-18:* the first release, the launch, comes once C2 to C5, M5 and M4 are all done (the user's choice, 2026-11-21, widening "after C3" of 2026-11-10: the user steps away from the mod after the launch, so it should give players and modders all of it), in this order: C2's cards, C3, C4, C5, M5, M4, the docs ([Docs plan](#docs-plan), added 2026-11-22), then the release ([Release steps](#release-steps)). `tools/release/zip.mjs` makes `EDGEmobile-<version>.zip` (EDGEmobile and EDGEphone) and `Chooms-<version>.zip`, laid out like the game folder; `notes.mjs` takes the notes from the changelogs; `.github/workflows/release.yml` makes test zips, or a release with both zips and the Nexus uploads once the pages exist (`nexus/`, `chooms/nexus/`). EDGEphone needs REDnode 0.105.1 (the key, the mouse and taps on a surface; until 0.2.1 it was 0.50.0, the in-game clicks of REDnode #31), Chooms! 0.73.1. Still to do for the platform's release (2027-01-01): the owner's looks and phone steps of MB7, MB9 and MB10, the Nexus page (its source drafted on 2027-01-01 in `nexus/`: `description.bbcode` and the form's fields in `README.md`, the words check clean; then the page made by the owner, MB1, and `nexus.json` pulled), the screenshots, the user's go. Also on 2027-01-01 the release workflow was set to carry EDGEmobile's zip alone and to run the Nexus words check |

### Docs plan

Asked for by the user on 2026-11-22, earmarked for after the feature work: "The EDGEmobile and EDGEphone wikis should be very thorough with numerous detailed sections on how the platforms work. EDGEphone should have quickstarts, coding examples, and a tutorial for building a mini phone app with screenshots." Written after M4 (so they describe the finished features and M4's sample app), before the release. **EDGEmobile's and EDGEphone's sections written on 2026-12-31** (20 pages, EDGEweb 1ed7dcd1 and 30e5e702, pushed on the user's word; each marked not released; 29 screenshot placeholders for the user). **The shared pages written on 2027-01-01** (EDGEweb 4dd752ea to 482c7589, each marked not released): the card on `index.html`, a benefit row and section 20 on `platform.html`, the glossary's rows and a group for the phone's words, three FAQ rows; `library.md` (the EDGE Library folder, not a list of tools) and `first-hour.md` (released tools only) have no place for them. The two sections were brought to 0.2.2 the same day (immersive mode, the screen drawn at rest, the key on screen, no pin, the runs of 2026-12-31). Still to write: Chooms!'s pages (released later, on GitHub only). **The quickstarts' and tutorial's apps became tested samples on 2026-12-31** at the user's word (`samples/hello`, `ping`, `ping-clock`, `street-log`, and `street-log-steps/step-02` to `09`, each the app at the end of that step; 28 checks in the apps mode), so EDGEweb can take the tutorial's pictures; the pages link them, with what building them corrected (Ping with the clock asks for REDnode 0.47.2, a catch on its first call, the off message, where step 8's line goes). Building them also found two bridge bugs, fixed the same day (`server/bridge.mjs`): REDnode's own words for a package switched off ("X is off") were not recognised, so players saw them in place of EDGEmobile's (the stale "is off" EDGEweb saw in Night City Now), and any error dropped the connection, so a package's own refusals added a listener each and its news came twice or more (one more check; 288 offline).

**Not released yet, said on every page.** EDGEweb's rule is that the wiki follows releases. The user chose on 2026-11-22 to write these pages before the launch, each marked as unreleased, as EDGEdirector's (formerly EDGEdir) pages are: a line under the title, "**EDGEmobile is not released yet.** This page describes what is built on its `main`, for review before the first release." The release's wiki step (below) takes the line off and sets the version.

| Part | Where | What |
|---|---|---|
| EDGEmobile's wiki section | EDGEweb, `docs/wiki/edgemobile/`, a new `EDGEmobile` entry in `wiki_sections` | A player's manual, thorough, following EDGEdeck's template, with many detailed pages on how the platform works: Overview (what it is, why, how it fits EDGE, status, page map); Install and set up (REDnode, the zips, the game folders); How it works (the PC as the phone's server, the two screens, the private web address and the two conditions that keep others out, the loader); Connecting your phone (the QR code, the one-time key, Allow, the pairing code, coming back by signature, Paired phones, Disconnect, after a restart); Installing on the phone (M5); The OS (home screen, dock, status line, themes, apps, swiping, the home bar); Mobile apps (finding, installing and removing them, what they may and may not do); Settings (complete); Privacy and security (what a phone can reach, what stays on the PC); Troubleshooting (firewall, Can't reach your game, iPhones unverified) |
| EDGEphone's wiki section | EDGEweb, `docs/wiki/edgephone/`, a new `EDGEphone` entry in `wiki_sections` | The phone in the game, and building phone apps for it: Overview; Using the phone in the game (the frame, dragging, Pin to HUD; the Connect drawer went with 0.0.6), and the phone in V's hand; **Quickstarts** (a "hello" app in five minutes; an app with a REDnode package behind it; reading the game's state from an app); **Coding examples** (`mobile-app.json`, the sandboxed frame, `/mobile.js`: `mobile(request)`, `mobile.share`, media addresses, themes and the design tokens, badges, dialing and messages through the library, a package's `mobile` service); **Tutorial: a mini phone app**, step by step, with a screenshot at each step (shown in the game and on a real phone), ending in an app the reader can zip and share; Reference (every manifest field and library call, from M4's guide); Troubleshooting |
| Chooms!'s pages | EDGEweb, its own section or pages beside EDGEmobile's (decide when writing) | The feed, people and corporations, the Story tab and the knowledge cards, settings, images and keys, DMs, the dossiers |
| The modders' guide (M4) | This repo's docs site, `docs/` (pages added to `nav` in `docs/_config.yml`) | The developer reference for mobile apps, as REDnode's guides are: the manifest, the library, the bridge, the security rules an app lives under, the sample app. The EDGEphone wiki links to it rather than copying it |
| Shared pages | EDGEweb: `wiki/library.md`, `glossary.md`, `first-hour.md`, `faq.md`, `wiki/index.md`, the card on `index.html`, the section on `platform.html` | EDGEmobile, EDGEphone and Chooms! rows, terms (pairing, the loader, mobile app), FAQ entries |

Screenshots: `shot.html` placeholders saying what each shot should show; the user supplies the pictures (EDGEweb's `CLAUDE.md`, Wiki). The tutorial's shots may be taken of a test harness or the sample app with the user's OK, never of the user's game or PC unasked.

### Release steps

The tooling is built (`tools/release/`, `.github/workflows/release.yml`); these are the steps for a release run, written down on 2026-11-22.

| # | Step |
|---|---|
| 1 | Each changelog's **Unreleased** section (`docs/changelog.md`, `docs/chooms/changelog.md`) becomes the version's section, with its **Nexus summary** under the heading: a `<!-- nexus` ... `-->` comment of short plain lines starting `New:`, `Changed:`, `Fixed:`, `Removed:`, `Other:` or `Needs:` (at most 120 characters and 12 lines; EDGErepo's README, "Nexus changelogs"; EDGEmobile #1, 2026-11-25). `notes.mjs --nexus` posts it with a "Full changelog" link and stops when it is missing or breaks a rule; the GitHub notes leave it out |
| 2 | README's status line names the version (`**Status: <version> released on <date>** ...`); the `status` badge in `tools/brand/badges.py` drawn again (`python -I tools/brand/badges.py docs/assets/brand/badges`) with the README's `<img alt>`; `node tools/release/readme-check.mjs --version <v>` passes |
| 3 | `node tests/all.mjs` passes |
| 4 | The release workflow: EDGEmobile's zip (EDGEmobile and EDGEphone), the GitHub release with notes from `notes.mjs`, the Nexus words check (`tools/release/nexus-words.mjs`, REDnode's file copied as it is) on the page and the summary, the Nexus upload once `nexus/nexus.json` exists. Since 2027-01-01 a release carries EDGEmobile's zip only (Chooms! is released later, on GitHub only; its route is decided when it is planned); test runs still build both |
| 5 | **The wiki at the release** (EDGEmobile #2): in `../EDGEweb` (`git pull` first), bring every page about EDGEmobile, EDGEphone and Chooms! up to the version: their wiki sections, their rows on the shared pages (`grep -rlin -e edgemobile -e edgephone -e chooms docs`), the card on `docs/index.html` and the section on `docs/platform.html`. Use the version's changelog sections and the list "For the next release's wiki" in `CLAUDE.md` (then empty it). At the launch, take the "not released yet" line off every page. Set each changed page's `reviewed`, follow EDGEweb's `CLAUDE.md` (Wiki), commit and push as `CyberbuildsAI`. A session step, not a workflow step |
| 6 | The dashboard entry in EDGEweb: the version, the phase, the hand tests |

### M1: built

Built on 2026-10-29, as EDGEmobile 0.0.2.

| Part | Where |
|---|---|
| The mod: web server, pairing, game time, the window's state | `edgemobile/mod.mjs` |
| Fetch and check of `cloudflared` 2026.10.6, the keeper's start and link | `edgemobile/server/tunnel.mjs`, `server/keeper.mjs` |
| The web server: a fixed list of files, the WebSocket's `Origin` check, Cloudflare's headers telling tunnel requests from local ones | `edgemobile/server/web.mjs` |
| Pairing: one-time key, one pairing at a time, Allow and Deny, session hashes in `phones.json` | `edgemobile/server/phones.mjs` |
| The in-game window (QR code, pairing code, connected phones, the page loaded from 127.0.0.1) | `edgemobile/spike/window.html`, `window.js` |
| The page the PC serves (pairing code, Night City's time and date, the delay both ways, camera and dialer checks) | `edgemobile/spike/phone.html`, `phone.js` |
| The loader, with its manifest, service worker and icons | `docs/phone/` |
| Libraries, shipped in the package's `node_modules` | `ws` 8.22.0, `qrcode-generator` 2.0.4 (both MIT, no dependencies) |

Even the spike follows the two conditions: a phone gets in only with the QR code's key and the player's Allow.

**Checked outside the game** (plain Node with a stand-in `rednode`, against real quick tunnels, 20 checks, all passed): the fetch matched its SHA-256; the tunnel was ready in 4 to 6 s; the page loads through it with its CSP; other paths and `phones.json` get the same "Not found."; a WebSocket from another origin, or claiming the local origin through the tunnel, is refused; a wrong key is refused after 1 s; the QR code leads to the loader; the game and the phone show the same pairing code; a used key is refused and dropped from the window; Allow gives a session whose hash only is kept; Deny refuses; the game's time arrives; the delay both ways (12 to 14 ms with this PC at both ends); the local session works at 127.0.0.1 and is refused through the tunnel; a restarted mod reuses the tunnel and the saved phone reconnects without pairing; the tunnel stops 15 s after the mod is gone. Cloudflare's headers on tunnel requests: `cf-connecting-ip`, `cf-ray`, `cf-visitor`, `cf-warp-tag-id` and others.

**Found:** a firewall that asks about programs connecting out (the user's did) asks about `cloudflared` on first start. The Connect window should say so in M2.

**First test in the game** (2026-10-29, the user's Android phone, Chrome 156 on Android 10). Passed: the fetch, the tunnel ready about 6 s after **Start** (address in 3 to 4 s, findable 1.6 to 2.1 s later), pairing through the loader with Allow, the game's time and date, the camera inside the loader's frame, installing the loader, the dimmed clock at the main menu, the page from 127.0.0.1 in the game's window, Skip the loader, hot reload (the restarted mod linked to the running tunnel and the phone was back 2 s later), Deny, Stop and Start, and no `cloudflared.exe` after quitting. Found, and fixed for the retest:

| Found | Why | Fix |
|---|---|---|
| The first **Start** failed: "An attempt was made to access a socket in a way forbidden by its access permissions" | Windows blocked `cloudflared` while the firewall's prompt was open; the second **Start** worked | The keeper recognises those words and says: allow `cloudflared` in the firewall, then press Start again. The mod no longer replaces the keeper's reason with "The tunnel stopped." |
| **Dial** without a target showed the browser's broken-page picture; **Dial (top)**, **Dial (new)** and **Message** (`_top`) worked | A `tel:` link without a target navigates the frame itself | The spike's plain **Dial** is gone. Rule for M3 and M4: the shell opens `tel:` and `sms:` links from the whole page, and mobile apps ask the `mobile` library to dial rather than writing links |
| The installed app showed the broken-page picture after a game restart | It framed the old address, which no longer exists; "Can't reach your game" came only after 10 s | The frame stays hidden behind "Connecting to your game…" until the PC's page says it is up. The loader also fetches the address first: a name that is gone fails at once, so "Can't reach your game" shows at once |
| The window listed the phone after the restart, read as still connected | The list shows every paired phone, online or not, under "Connected phones" | Renamed **Paired phones** |

**Retest** (2026-10-29, the same phone): steps 1 to 6 passed with the fixes. The delay, median round trips through the tunnel: phone → PC → phone 44 ms, PC → phone → PC 102 ms. Why the PC's way round is slower is *unverified*; a likely cause is the phone's Wi-Fi power saving, which holds traffic to the phone until the radio wakes (about every 100 ms), while the phone's own pings go out when it is awake. Step 14: "Connecting to your game…", then "Can't reach your game", without the broken page. That is the expected result, but it is not what a player expects: the installed app cannot find the game's new address without a scan (see [M2 plan](#m2-plan), "Reaching the game after a restart").

A new address still needs Allow again, since the page keeps its session under the old address: the loader keeping the session is M2's work (see [Pairing and security](#pairing-and-security)).

### M1 test

On the PC with the game, and the user's Android phone. Deploy first: `.\tools\deploy.ps1 -GameDir 'E:\SteamLibrary\steamapps\common\Cyberpunk 2077'` (the game closed). The loader must be live at https://edgemodders.github.io/EDGEmobile/phone/ (GitHub Pages publishes it on push).

| # | Step | Expect |
|---|---|---|
| 1 | Start the game. F10, the launcher, the **Mod Manager**: switch on **EDGEmobile**, pin it to the launcher, open it | The window says what the tunnel is and how others are kept out, with **Get cloudflared** (55 MB) |
| 2 | Press **Get cloudflared** | A progress bar, then **Start**. Allow `cloudflared` if a firewall asks |
| 3 | Press **Start** | A few seconds, then a QR code with a 60 s countdown, the address under it |
| 4 | Load a save. Scan the QR code with the phone's camera | The loader opens in Chrome, then the PC's page with a pairing code |
| 5 | Compare codes; press **Allow** in the game | The phone shows Night City's time and date (from 1 January 2077). Under it, the **Delay** panel: note its two **median** lines, in ms. The window lists the phone, online, with its round trip |
| 6 | On the phone: **Take a photo**, **Live camera**, **Dial (top)**, **Dial (new)** and **Message** | Each works inside the loader's frame |
| 7 | Accept the loader's **Install** (or Chrome's menu, Add to Home screen). Open the installed app | It opens the game's page again without a new scan |
| 8 | Go back to the main menu | The clock dims, "No signal from Night City" |
| 9 | In the window, the **In the game** tab: **Load it here** | The same page, from 127.0.0.1, connected as "This PC" |
| 10 | Turn on **Skip the loader**, scan again with a second browser or after **Disconnect** | The PC's page opens directly, without the loader |
| 11 | Hot reload on (launcher settings), then save `mod.mjs` in the deployed folder, `<game>\red4ext\plugins\REDnode\apps\edgemobile` (add an empty line) | The mod restarts; the address stays the same and the phone reconnects by itself |
| 12 | Scan a QR code and press **Deny** | The phone says it is not connected |
| 13 | **Stop the tunnel**; then **Start** again and pair; then quit the game | After the quit, Task Manager shows no `cloudflared.exe` |
| 14 | Restart the game, start the tunnel, open the installed app | "Connecting to your game…", then "Can't reach your game" within a second or two, never the browser's broken-page picture. A new scan connects (with Allow, until M2) |

Send back: the delays, and, if anything failed, `tunnel.log` from EDGEmobile's data folder (`%APPDATA%\@rednode\overlay\packages\edgemobile\`) and the mod's lines in `red4ext/logs/rednode-mods.log`.

**Retest after the fixes** (only what changed or was not measured): deploy again with the game closed, then steps 1 to 6 (the window now says **Paired phones**; note the delays), and step 14. The firewall message cannot be retested once `cloudflared` is allowed; it was checked outside the game with a stand-in that fails with Windows' words.

### M2 plan

Agreed with the user on 2026-10-29. M2 turns the spike into the real onboarding, and changes how a paired phone proves itself, so that after a game restart one scan brings it back with no pairing code and no Allow.

**Reaching the game after a restart.** A quick tunnel's address is new at each start, and the installed app cannot learn it by itself.

| Option | Status |
|---|---|
| One scan per game session: a paired phone that scans the new QR code is back at once | **M2** (agreed 2026-10-29). Always kept, as the fallback |
| A lookup service: the PC tells it its new address at each start, and the installed app asks it, so no scan is needed | **Later** (agreed 2026-10-29), on the user's AWS server behind NGINX, beside the loader. Designed in its own phase, with its own security check. On 2026-12-10 EDGEmods offered its **My PCs** lookup on edgemods.ai (its slice S4) for both tools ([#3](https://github.com/Edgemodders/EDGEmobile/issues/3)). This session's view on the issue: yes, if a phone needs no EDGEmods account, a phone reads only its own PC's entry by signing with its pairing key, the answer is only a `*.trycloudflare.com` address, and getting in is unchanged. Not decided; not in the first release. On EDGEkit's Remote control reusing the tunnel and pairing (the same issue, 2026-12-13): EDGEkit copies `tunnel.mjs`, `keeper.mjs` and `phones.mjs` with a note of the commit, uses a loader origin of its own, and EDGEmobile opens an issue on EDGEkit when it changes one of them for a security reason; #3 closed |
| The player's own Cloudflare account and a named tunnel | Not planned: a sign-up and setup for each player |

**The loader's own address** (agreed 2026-10-29): `https://mobile.edgemodders.ai/`, on the user's AWS server. NGINX passes each request on to the files on GitHub Pages (`docs/phone/`), so a push still publishes the loader, and the phone sees one origin of its own, apart from every other Edgemodders site. Let's Encrypt certificate, renewed by certbot's cron job (dry run passed 2026-10-29); HTTP redirects to HTTPS; HSTS. The copy at `edgemodders.github.io/EDGEmobile/phone/` stays, as NGINX's source, but the QR code and the PC's page name only the new address.

**How a paired phone proves itself.** Replaces the session key of M1, and designs the *proposed* rule in [Pairing and security](#pairing-and-security):

1. The loader makes an ECDSA P-256 key pair with the browser's WebCrypto, **non-extractable**: the browser signs with it, but no script, not even the loader's own, can read the private key out. It is kept in the loader's IndexedDB, on the loader's own origin.
2. The PC keeps each phone's **public key** only, in `phones.json`. A copy of the file lets no one in, and nothing in it is secret.
3. On each connection the PC sends a fresh random challenge. The page in the frame asks the loader to sign it. The loader signs `edgemobile-auth`, **the origin it is framing** (chosen by the loader, never by the page) and the challenge, and the page sends the signature. The PC checks it with the phone's public key, its own tunnel address and the challenge it sent.
4. Pairing a new phone is as in M1, with the public key added: the QR code's one-time key, the pairing code, **Allow**. Both conditions stay for every new phone.
5. A paired phone that scans a new QR code, or opens the installed app while the address is the same, is in by its signature alone.

What it stops: a QR code made by someone else, naming another site, gets the loader to frame that site, and the site can ask for signatures, but each names that site's own origin, so the player's PC refuses them. A stolen `phones.json` holds no secret. The page in the frame never holds anything that lets it in later.

A browser without the loader (a direct link) has no lasting key: its page makes a key of its own, kept only under that tunnel address, so it pairs again with Allow after each restart. The page from 127.0.0.1 in the game keeps the local session of M1, refused through the tunnel as now.

**Who may frame the PC's page.** The page served through the tunnel gets `frame-ancestors https://mobile.edgemodders.ai`, so no other site can show it in a frame. The page from 127.0.0.1 gets no frame rule yet: the in-game phone window that frames it comes in M3, and its rule with it.

**The parts.**

| Part | What changes |
|---|---|
| Connect window (`edgemobile/connect/`, replacing `spike/window`) | The first-time text on the tunnel and the two conditions; the firewall note; **Get cloudflared**, **Start**, **Stop the tunnel**; the QR code, made again by itself when its minute runs out while the window is open; **Allow** and **Deny**; **Paired phones** with online or offline and **Disconnect** (which drops the public key). The spike's **Skip the loader** goes |
| Setting: **Start the tunnel when the game starts** | Off by default (agreed 2026-10-29). On, the tunnel starts with the game when a phone is paired. Meant for the lookup service, when it becomes the default |
| Loader | The key pair and the signing (above), answering only its own frame and only for the origin it frames. On "Can't reach your game", a **Scan** button that reads the QR code with the phone's camera inside the app (Chrome's barcode reader on Android, *unverified*); the camera app stays the fallback |
| Phone page (`edgemobile/shell/`, a start of the shell) | Pairing, then a plain connected screen with Night City's clock and date. The home screen itself is M3. The spike's camera, dialer and delay checks go |
| Server | Public keys in `phones.json`; the challenge and signature check; `frame-ancestors`; the loader's address in the QR code and the page. M1's paired phones pair once more |
| Kept | The tunnel, the keeper, reuse after a mod restart, `cloudflared` ending with the game |

### M2: built

Built on 2026-10-29, as EDGEmobile 0.0.3.

| Part | Where |
|---|---|
| Pairing, the challenge and the signature check, public keys in `phones.json` (M1's phones are dropped and pair again) | `edgemobile/server/phones.mjs` |
| The web server: the shell's files, `frame-ancestors https://mobile.edgemodders.ai` through the tunnel, each connection's origin passed to pairing | `edgemobile/server/web.mjs` |
| The mod: a challenge on each connection, the loader's address in the QR code, the setting **Start the tunnel when the game starts** | `edgemobile/mod.mjs` |
| The Connect window | `edgemobile/connect/window.html`, `window.js` |
| The phone page: pairing, then Night City's clock; signs through the loader, or with a key of its own when opened directly | `edgemobile/shell/index.html`, `phone.js` |
| The loader: the key pair, signing for its own frame only, **Scan the code** | `docs/phone/`, served at https://mobile.edgemodders.ai/ |

The spike's files (`edgemobile/spike/`) are gone.

**Checked outside the game** (plain Node with a stand-in `rednode`, against real quick tunnels; Node's WebCrypto signs as a phone's browser does; 34 checks, all passed): an M1 phone is dropped; the page through the tunnel carries the frame rule, the one from 127.0.0.1 does not; `phones.json`, the window and the mod are not served; each connection gets a challenge first; refused, each after the pause: an unknown phone without a key, a signature made for another site even with a valid key, a signature over another connection's challenge, a broken signature, the key without a public key, a wrong key, the same key twice; the game and the phone show the same pairing code; `phones.json` keeps the public key only; the paired phone is back by signature alone (130 ms), also with a stale key; its signature for another site is refused; Deny; Disconnect closes the phone and drops its key; the local session works at 127.0.0.1 only; a restarted mod reuses the tunnel and the phone is in by signature; with the setting on, the tunnel starts with the mod and the phone is in at the new address with no Allow.

**Checked in Chrome on the PC** (the real loader at https://mobile.edgemodders.ai/, a real tunnel, Allow pressed by the harness): the loader made a P-256 key the browser reports as not extractable; the frame showed the PC's page; it paired; opened again with no key, it was in by signature with no pairing code; the PC's page refused to be framed by any origin but the loader's (tried from its own origin); opened directly, the page made a key of its own, also not extractable, and without a QR key showed "Not connected".

**Found:** Windows Firewall allows a program by its path, so a copy of `cloudflared` in another folder is blocked again: the harness's copy was, and the window's firewall message showed, as built in M1. Players are not affected, since EDGEmobile keeps one folder per `cloudflared` version; a new pinned version means one new firewall prompt.

Left to the M2 test, and confirmed there: **Scan the code** (Chrome's barcode reader on Android), the installed app sharing the loader's key with Chrome after a scan with the camera app, and the Connect window in the game.

### M2 test

On the PC with the game, and the user's Android phone. Deploy first: `.\tools\deploy.ps1 -GameDir 'E:\SteamLibrary\steamapps\common\Cyberpunk 2077'` (the game closed). On the phone, uninstall the M1 app (from `edgemodders.github.io`) first: the PC's page no longer shows inside it.

| # | Step | Expect |
|---|---|---|
| 1 | Start the game. F10, the launcher, open **EDGEmobile** | The Connect window: **Start**, with the firewall note. **Paired phones** is empty: the M1 phone must pair again |
| 2 | **Start** | A QR code; when its minute runs out, a new one follows by itself |
| 3 | Load a save. Scan with the phone's camera | Chrome opens `mobile.edgemodders.ai`, then the pairing code |
| 4 | Compare codes; **Allow** | The phone shows Night City's clock and date. The window lists the phone, online |
| 5 | Install the app (its **Install**, or Chrome's menu, Add to Home screen). Close Chrome. Open the installed app | Connected, with no scan and no Allow |
| 6 | Quit the game. Start it again, and **Start** the tunnel. Open the installed app | "Can't reach your game", with **Scan the code** |
| 7 | **Scan the code**, at the game's QR code | Connected, with no pairing code and no Allow |
| 8 | Quit and restart the game again; **Start**. This time scan with the phone's camera app instead | Connected, in Chrome, with no Allow. Open the installed app: connected there too |
| 9 | Turn on **Start the tunnel when the game starts**. Quit and restart the game, and load a save without opening the window | The tunnel starts by itself (open the window to see it ready). Scan: connected with no Allow |
| 10 | **Disconnect** the phone | The phone shows "Not connected". Scanning again needs the pairing code and Allow |
| 11 | Scan, and press **Deny** | "Not connected" |
| 12 | Quit the game | Task Manager shows no `cloudflared.exe` |

Send back: anything that did not match, and if the tunnel misbehaved, `tunnel.log` from `%APPDATA%\@rednode\overlay\packages\edgemobile\` and the mod's lines in `red4ext/logs/rednode-mods.log`.

**Result** (2026-10-29, the user's Android phone): all 12 steps as expected. A paired phone came back after each game restart with one scan, by **Scan the code** in the installed app and by the camera app, with no pairing code and no Allow; the setting started the tunnel with the game; Disconnect and Deny refused; `cloudflared` ended with the game.

### M3 plan

Agreed with the user on 2026-10-29. M3 builds the OS's first screen on both screens, the phone in the game, and the two themes.

**What the game offers** (read from REDnode's game API reference for 2.5; *unverified* in the game):

| Value | How | Shown as |
|---|---|---|
| District | `PreventionSystem.GetCurrentDistrict()` gives the `District`; its record's `LocalizedName()` (a LocKey, read through REDnode's localization) and `ParentDistrict()` | The top district, "Watson" |
| Weather | `WeatherSystem.GetRainIntensityType()`: no rain, light or heavy. Its listener reports only rain too. The named weather (smog, fog, sandstorm) is not reachable from scripts | "Light rain", "Heavy rain", nothing when dry |
| Temperature | None | Left out: the status line is "Watson · Light rain" |

**The parts.**

| Part | What |
|---|---|
| Home screen (`edgemobile/shell/`) | The prototype's Home screen: the skyline and grid behind; the status line; Night City's clock, the rule and the date; the app grid, holding **Settings** until mobile apps arrive in M4; the page dots; the dock. Pairing stays as the first screen of a new phone. Laid out for 360 to 430 px wide |
| The dock on a real phone | **Phone** opens the dialer (`tel:`), **Messages** the messaging app (`sms:`), **Camera** the phone's camera (the photo stays on the phone; nothing is sent), **Browser** a new browser tab. Each opens from the whole page, not the frame (M1's rule) |
| Settings | A screen with **Theme**: Night City or Edgemodders. The choice goes to the PC (`settings.json`), and every connected screen switches at once |
| Themes | Colour sets over the same layout, as CSS custom properties, so every later screen gets both. **Night City**: the design system as it is. **Edgemodders**: yellow takes red's role as the voice (titles, the main button, the rule, the active item), cyan stays interaction, green success, red attention (badges); the 32 px cyan grid with the soft yellow glow from the banner; yellow corner brackets on hero panels (the clock). Cyan wherever the house style might suggest blue (the user, 2026-10-29) |
| The phone in the game | EDGEmobile's window becomes the phone: a transparent, borderless page with a solid phone frame in the game's UI red, `#ff6158` (REDnode's own `hud` theme, which matches the game's menus), 336 × 704 px on screen. Only the frame's four edges are drag handles (`data-rednode-drag`; REDnode sends each handle to the game as a rectangle, so one handle around the whole phone would cover the screen too); the screen inside takes taps and scrolls as usual. The screen is the shell from 127.0.0.1 with the local session (M1), so both screens run the same code and data. No dock in the game. **Pin to HUD** in REDnode's Mod Manager keeps it on screen during play (in play, the game keeps the mouse: the phone shows but takes taps only with the overlay open, F10) |
| Connect a phone | A drawer beside the phone, opened from a small icon on the frame, and by itself when a phone asks to pair. The same content as the M2 Connect window |
| Fonts | Chakra Petch, Rajdhani and JetBrains Mono shipped as woff2 in `edgemobile/shell/fonts/` with their SIL Open Font License files, served to both screens, so nothing is fetched from Google |
| Frame rule from 127.0.0.1 | `frame-ancestors file:`: REDnode's app pages are `file://` pages, so the game's window may frame the shell and no website can. Checked in Chrome: a `file://` page framed it under this rule; `'none'` and `'self'` refused it (*unverified* in REDnode's Electron) |

### M3: built

Built on 2026-10-29, as EDGEmobile 0.0.4.

| Part | Where |
|---|---|
| The phone in the game: the frame, the four drag edges, the screen, the Connect drawer | `edgemobile/game/window.html`, `window.js` (the M2 Connect window, `edgemobile/connect/`, is gone) |
| The home screen, Settings, the dock | `edgemobile/shell/index.html`, `phone.js` |
| The Edgemodders theme | `edgemobile/shell/theme/themes.css` |
| The fonts and their licences | `edgemobile/shell/fonts/` (Fontsource 5.3.0 packages, 260 KB) |
| The district and the rain, the theme kept on the PC and sent to every screen | `edgemobile/mod.mjs` |
| Fonts served (cached for a day), `font-src 'self'`, the frame rule from 127.0.0.1 | `edgemobile/server/web.mjs` |

**Checked outside the game** (the harness, against real quick tunnels, with a stand-in game whose district record is a sub-district under Watson, named through a LocKey, and light rain; 41 checks, all passed): every M2 check; the top district and the rain arrive with the time ("Watson", "light"); the theme is sent on connecting; a theme chosen on one screen reaches the others and is kept in `settings.json`; an unknown theme is ignored; the 16 font faces and the woff2 files are served, cached for a day; the page allows fonts and styles from itself only, with no Google address left; nothing else is served from the fonts folder; the page from 127.0.0.1 carries `frame-ancestors file:`.

**Seen in headless Chrome** at 390 × 844: the home screen in both themes against the prototype; Settings; the in-game window from its `file://` page with the shell in its screen, under the new frame rule. Found and fixed: Edgemodders turned the dock's Browser button red (it uses the yellow that the theme gives to attention), and the skyline's tower stayed red; the button is now always yellow and the tower follows the voice colour.

*Unverified until the M3 test:* everything that reads the game (the district through `PreventionSystem`, its LocKey through `GetLocalizedText`, the rain through `WeatherSystem`: how REDnode returns their handles and enums is a guess, so the mod accepts several shapes and logs the first failure of each as "Status line: could not read …"), the window in REDnode (transparent, the drag edges, the drawer, Pin to HUD), the frame rule in REDnode's Electron, and the dock on the phone.

**Found at the first launch** (2026-10-29): the game crashed twice on launch, an access violation reading `0x280`. REDnode's log, a second before each crash: "rtti.call: GetWeatherSystem crashed inside the game". The phone window now opens with the game, so the in-game screen connects while the game boots; `mainMenu` is still false then, so the mod asked for the weather system before the world existed. Fixed in 0.0.5: no call into the game's world systems (time, district, rain) unless V is in the world, checked with REDnode's `game.player.position()` (which rejects safely with no player) before each round of calls, about once a second, since loading another save from the pause menu takes the world away without passing the main menu; and one tick at a time, so a slow answer does not pile calls up. Checked with a `boot` mode in the harness: the in-game screen connected with no player, 6 ticks went by with no time, no place and no world call, then V arrived and the time, district and rain followed within 5 s; when V went away again without the main menu, no world call was made. All 41 checks passed again. Rule from this: **never call into the game's world before V exists.**

### EDGEphone: the phone as its own app

Asked for by the user on 2026-10-29, after the first M3 run in the game: the phone in the game becomes **EDGEphone**, a REDnode app of its own, kept in this repo (`edgephone/`) and installed beside EDGEmobile, so each is pinned and switched on its own. EDGEmobile keeps its M2 window for connecting a phone (`edgemobile/connect/`), and the drawer and the tab on the frame go. Built as 0.0.6.

| Part | How |
|---|---|
| EDGEphone | A window only, no Node mod: `window.html` (the frame, the four drag edges, the screen) and `window.js`. `requires` EDGEmobile 0.0.6 or later |
| Its screen | `service.connect('edgemobile')`, then `screen()`: the shell's address at 127.0.0.1 with a local session. Every 3 s it asks `run()`; a new run (EDGEmobile restarted) gets a new screen. EDGEmobile off: "EDGEphone needs EDGEmobile: switch it on in the Mod Manager" |
| EDGEmobile's service | `service.mjs`, beside `mod.mjs` in the same worker (REDnode imports both by their plain file addresses, so they share one module). `screen()` and `run()` refuse every caller but `edgephone`: other packages, assistants and calls with no caller |
| Deploy | `tools/deploy.ps1` copies both packages |

**Checked outside the game:** the harness's `boot` mode (8 checks, all passed) adds: EDGEphone gets its screen and the run from the service; the screen's session is in at 127.0.0.1; another package, an assistant or no caller is refused, for both functions. The 41 earlier checks all passed again.

**The first M3 run in the game** (2026-10-29, 0.0.5): it launched without a crash, the phone showed in the game, and the theme switched both screens. The district's name came from the record's own name ("Watson"): the game's `GetLocalizedText` takes a `script_ref<String>`, which REDnode cannot pass yet ("script_ref parameters are not supported yet"), so names are the game's English record names for now.

**EDGEphone test** (0.0.6; the M3 test below still holds, with EDGEphone for the phone and EDGEmobile's window for connecting):

| # | Step | Expect |
|---|---|---|
| 1 | Start the game. F10, the **Mod Manager** | **EDGEphone** and **EDGEmobile** listed apart. Switch both on; pin each to the launcher as you like |
| 2 | Open EDGEphone | The phone, with no tab on its frame, its screen showing the home screen |
| 3 | Open EDGEmobile | Its M2 window: the tunnel, the QR code, Allow and Deny, Paired phones |
| 4 | **Pin to HUD** for EDGEphone only, then F10 back to the game | The phone stays on screen; EDGEmobile's window does not |
| 5 | Pair or scan from EDGEmobile's window; change the theme on the real phone | Both screens follow, as in M3 |
| 6 | Hot reload on, save `mod.mjs` in the deployed `edgemobile` folder | EDGEphone's screen is back within a few seconds |
| 7 | Switch EDGEmobile off in the Mod Manager, then on | EDGEphone says it needs EDGEmobile, then shows its screen again |

### 0.0.7: REDnode's world flag and the game's text

REDnode 0.47.2 shipped both requests from the first M3 run (REDnode [#25](https://github.com/Edgemodders/REDnode/issues/25) and [#26](https://github.com/Edgemodders/REDnode/issues/26), both passed in the game on 2026-10-30). EDGEmobile and EDGEphone 0.0.7 require it.

| Part | Before (0.0.5 to 0.0.6) | Now (0.0.7) |
|---|---|---|
| When to read the world | `worldReady()`: `game.player.position()` before each round of calls, at most once every 900 ms | `game.state().world`, then each change through `game.onState`. False while the game starts, at the main menu and from the start of every load, the pause menu's too |
| The time system | Kept between ticks | Asked for on each tick. REDnode refuses `GameInstance` calls while V is out of the world, but not methods on objects a mod holds, so nothing from the world is kept |
| Back in the world | The place was read within 5 s | The place is read on the next tick |
| The district's name | The record's English name (`EnumName`), since `GetLocalizedText` could not be called | `loc.text` on its LocKey, in the player's language. The record's name stays as the fallback |

**Checked outside the game:** the harness's stand-in `rednode` now follows 0.47.2: `world` and its events, `GameInstance` calls refused while it is false, `loc.text` in two languages, and every call into the world counted, held objects too. The `boot` mode (13 checks) goes through the game starting (REDnode's main menu, then the plugin's "not the main menu" with no V yet, when the old mod crashed the game), V arriving, a load from the pause menu, V back in another language, a key with no text, and the main menu: no call into the world while V was out of it, the place back within a second. With full, relink and auto, 54 checks, all passed.

**0.0.7 test** (with the EDGEphone test above, if it is not done yet). REDnode 0.47.2 or later in the game.

| # | Step | Expect |
|---|---|---|
| 1 | Start the game with EDGEphone pinned to the HUD, or open it at the main menu | No crash. Its screen shows the clock dimmed, "No signal from Night City" |
| 2 | Load a save | The district and the rain within a second or two of V showing |
| 3 | From the pause menu, load another save | The status line goes to "No signal" during the load, and is back after it |
| 4 | Exit to the main menu | "No signal from Night City" |
| 5 | If you play in another language: the district's name | In that language |

Send back: anything that did not match, and the lines of `red4ext/logs/rednode-mods.log` with `[edgemobile]` in them.

**Results** (2026-10-30, on the PC, REDnode 0.48.1): the EDGEphone test (done earlier) and the 0.0.7 test **passed**. The log showed EDGEmobile's service ready and EDGEphone connected at once, no district name error (the names come through `loc.text`), and no crash. Two notes:

- At the start of the load from the pause menu, a round of reads already under way had its last calls refused by REDnode: "Status line: could not read the district (the rain): V is not in the world yet". `sound-test` hit the same in the same second: the world goes away between one call and the next, before the mod hears of it. Harmless, since REDnode refused the calls, but it reads as a failure and uses up the one line per kind of failure that a run logs. Fixed in 0.0.8: that refusal is taken as the world going away. The round stops there, no call is made until `onState` brings V back, and nothing is logged. Checked in the harness with a load starting at the district's call and at the rain's, the mod hearing of it 3 s later: one refused call, then none, no time or place on the phone, no log line (61 checks in all, passed).
- EDGEmobile was off when the game started and was switched on after the main menu, so a start with it on was not seen in this run. REDnode's own test checked its guard while the game starts.

### M3 test

On the PC with the game, and the user's Android phone (already paired in M2). EDGEmobile 0.0.5 is deployed.

| # | Step | Expect |
|---|---|---|
| 1 | Start the game. F10, open **EDGEmobile** from the launcher | A phone with a solid red frame at the right of the screen, the game showing around it. Its screen shows the home screen, with no dock |
| 2 | Drag the phone by its red frame. Then try to drag from the screen | The frame moves the phone. The screen does not move it; **Settings** opens with a tap |
| 3 | Compare the frame's red with the game's own menus (the inventory, the map) | Same red, or say how it differs |
| 4 | Load a save | The status line shows the district ("Watson · …"), and "Light rain" or "Heavy rain" when it rains. Go back to the main menu: "No signal from Night City", the clock dimmed |
| 5 | Travel to another district, and wait for rain if you can | The status line follows within a few seconds |
| 6 | The small red tab on the frame's right: **Connect a phone**. **Start** | The drawer beside the phone, then the QR code |
| 7 | On the phone, open the installed app, **Scan the code** | Back with no Allow. The home screen, with the dock |
| 8 | The dock on the phone: **Phone**, **Messages**, **Camera**, **Browser** | The dialer, the messaging app, the camera (then "Photo taken. Nothing was sent to the game."), a browser tab |
| 9 | On the phone: **Settings**, **Edgemodders** | Both screens turn yellow at once, with the house grid and the corner brackets on the clock. Switch back from the phone in the game |
| 10 | Close the drawer. **Disconnect** is in it: open it again and **Disconnect** the phone, then scan again | The drawer opens by itself with the pairing code. **Allow** |
| 11 | Mod Manager › EDGEmobile › **Pin to HUD**. F10 back to the game | The phone stays on screen while you play (it takes taps only with the overlay open) |
| 12 | Hot reload on, save `mod.mjs` in the deployed folder | The phone in the game reconnects by itself; the real phone too |

Send back: anything that did not match, and every line of `red4ext/logs/rednode-mods.log` starting `[edgemobile] Status line:` (the game calls that failed).

## Answered questions

Agreed with the user on 2026-10-29, as recommended.

| Question | Answer |
|---|---|
| The loader's own origin (see [Installing on the phone](#installing-on-the-phone-pwa)) | GitHub Pages for the spike, then `https://mobile.edgemodders.ai/` from M2, on the user's AWS server (agreed 2026-10-29; see [M2 plan](#m2-plan)) |
| Where mobile apps are installed | Beside EDGEmobile's folder, in `red4ext/plugins/REDnode/mobile-apps/`, so installing one does not restart EDGEmobile under hot reload, and an EDGEmobile update never touches them. The folder moves in M4 |
| The date's start, since the game has no calendar date | 1 January 2077 plus the game's day count |
| The clock with no save loaded (main menu) | The last game time read, frozen and dimmed, with "No signal from Night City". With the game closed the tunnel is closed too, and the loader shows its offline screen |
| Should the two screens mirror each other's navigation? | No: shared data, separate navigation |
| How to open the phone in the game | The launcher now, a key once REDnode has package keys |
| The folder name `mobile-apps` | Kept: it says what goes there, beside the REDnode word "apps" |
| Encrypt end to end, so Cloudflare cannot read the traffic | Later, after M5 |
| Fetch `cloudflared` at first use, or ship it in the zip | Fetch it, as REDagent fetches the Agent SDK |

## What it may ask of REDnode

These are needs EDGEmobile may raise as `request` issues on REDnode, once a phase shows they are real:

| Need | Why |
|---|---|
| A permission that tells the player a package starts a tunnel or another program | Players should be told, as they are for `admin` and `agent`, with how the package keeps others out |
| A key that opens a package's window | Bring up the phone during play |
| A zoom or scale for page windows | Fit a 390 × 844 phone on any screen |
| A package call for a picture of the game | The in-game camera. Today only the MCP server's `game_image` takes one |

Raised on 2026-10-30, from the first M3 run in the game:

| Issue | Need |
|---|---|
| [REDnode #25](https://github.com/Edgemodders/REDnode/issues/25) | A "V is in the world" flag in `game.state()`, so mods never call world systems too early (the launch crash) |
| [REDnode #26](https://github.com/Edgemodders/REDnode/issues/26) | Localized text for Node mods: a LocKey to text in the player's language (district names) |

EDGEmobile is not affiliated with CD Projekt RED or Cloudflare.
