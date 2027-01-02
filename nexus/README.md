# EDGEmobile on Nexus Mods

The source of EDGEmobile's Nexus Mods page lives here, so updates are edits in the repo, not in Nexus's text box, as with REDnode's `nexus/`. **The page does not exist yet** (drafted 2027-01-01): the owner creates it (dashboard ref MB1), then `node ../EDGErepo/tools/nexus/nexus.mjs pull` from this repo's folder writes `nexus/nexus.json`, and from then on the release workflow updates the page. Until `nexus.json` exists, the workflow leaves Nexus alone.

The page describes **the platform only**: EDGEmobile and EDGEphone. Chooms! has no Nexus page, since it needs paid services, and the owner's rule of 2026-12-17 keeps every paid service off Nexus. `tools/release/nexus-words.mjs` (REDnode's list, copied as it is) checks the description and each release's summary, and the release workflow runs it. It reads words only: look at every picture by eye too.

| File | What it is |
|---|---|
| `description.bbcode` | The page's description, in Nexus's BBCode. Paste the whole file into the description field (the editor's source mode, or switch to BBCode) |
| `README.md` | This page: the other fields of the Nexus form, the download file, and how to update |

## The Nexus form

| Field | Value |
|---|---|
| Mod name | EDGEmobile |
| Version | EDGEmobile's version, from `edgemobile/rednode-app.json` (EDGEphone keeps the same) |
| Category | Utilities, or Modders Resources and Tutorials (check the list for Cyberpunk 2077 when creating the page) |
| Brief overview | A phone for Night City, in the game and on your real phone: its own home screen and apps, a phone in V's hand, and a platform for modders' phone apps. Needs REDnode. (255 characters at most; this is 165) |
| Author | Edgemodders |
| Language | English |
| Primary image | `docs/assets/brand/social.png` (1280 x 640). The banner (`docs/assets/brand/banner.png`) is already at the top of the description |
| Requirements | REDnode (its Nexus page, mod 35419), which brings RED4ext and redscript. Optional, noted as such: EDGEdeck (note: "An easy way to install and remove it; Vortex or extracting by hand work too.") |
| Permissions | MIT: open source, free to modify and redistribute with the license notice (`LICENSE.txt` in each folder of the zip) |
| Tags | Utility, user interface, modders resource, phone |

The description has screenshot placeholders in cyan italics (`[Screenshot N: ...]`). The pictures are the owner's to take (pictures of the running game stay the owner's). Upload each to the page's Images tab, then replace its placeholder line with `[img]<the image's Nexus URL>[/img]` and a one-line caption.

## The download

One main file: `EDGEmobile-<version>.zip`, laid out like the game folder, so Vortex, EDGEdeck and an extract by hand all put it in the same place:

```
red4ext/plugins/REDnode/apps/edgemobile/    EDGEmobile: the server, the phone's software, the Connect window
red4ext/plugins/REDnode/apps/edgephone/     EDGEphone: the phone in the game
archive/pc/mod/EDGEphone.archive            V's animations of taking out and putting away the phone
```

Not in the zip: Cloudflare's `cloudflared` (EDGEmobile fetches it on the player's word and checks its checksum), Chooms! (released later, on GitHub only), and the sample apps (in the repo's `samples/`).

For `nexus.json`'s `upload`, when it is made: name `EDGEmobile`, category `main`, primary, mod manager on, archive the previous version; a description such as "EDGEmobile {version} for game 2.51: EDGEmobile and EDGEphone, the phone in the game. Install with Vortex or EDGEdeck, or extract into the game folder. Needs REDnode." (Nexus takes at most 255 characters; `nexus.mjs check` counts them.)

## Updating

- The description: edit `description.bbcode` here; the next release with **Update Nexus Mods** ticked sends it.
- The changelog: each version's section in `docs/changelog.md` carries a short Nexus summary (`<!-- nexus` ... `-->`, docs/design.md, Release steps); `notes.mjs --nexus` prints it and the workflow posts it.
