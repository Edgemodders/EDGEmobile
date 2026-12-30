# Chooms!'s dossiers

The pictures and places Chooms! ships for each person, and the profile picture of each corporation and gang. A player starts with them in Chooms!'s settings window in the game, and can then change, add or remove them; **Reset to default** brings these back.

Each person has a folder named by their id in `chooms/rednode/roster.json`:

| File | What |
|---|---|
| `portrait.png` | Their face, shoulders up. Their picture in the app |
| `body.png` | Head to toe, standing, on a plain background if you can. Used for photos of them doing something |
| `places/<name>.png` | A place where photos of them are taken |
| `places/<name>.md` | Beside each place: the place in one line, then what they might do there, one per line |

A corporation or gang has a folder too, with one image: `portrait.png`, its profile picture in the app (a gang's tag or graffiti, or one of its own in its colours; a corporation's logo on a building, a sign or a screen), from photo mode, filling a square, as it is shown in a circle. It has no body image or places, since its posts are text. Its picture is the bundled one only: the settings window in the game does not change it.

Delamain is an AI, so his folder has only `portrait.png`: his face as his cabs' screens show it. He has no body image or places. His photos are that face, its look changed to fit what he posts.

Johnny Silverhand never posts and has no photos, so his folder has only `portrait.png`: his picture beside his comments, which only V sees.

PNG, JPG and WebP all work. A place's `.md` looks like this:

```markdown
# The Aldecaldos camp
- working on her car
- around the campfire
- polishing her rifle
```

The places already written are suggestions: change them, remove them, or add your own. A `.md` with no image beside it yet is a place still to take; it is left out until its image is there. Name the image as the `.md`: `places/aldecaldos-camp.md` takes `places/aldecaldos-camp.png`.

**Where the person would be** (the owner's rule, 2026-12-22): Chooms! puts the person into a place's picture, so each picture must have room for them, doing what its lines say: at eye level, with somewhere to stand or sit. An outdoor picture is fine with a sidewalk or another reasonable place for them; a bird's eye view or a view straight up is not. A stand-in place is fine, with its title and lines changed so they do not contradict the picture. The owner retook the high views at eye level on 2026-12-22: Dino's Corpo Plaza, Hanako at the foot of Arasaka Tower, Mr. Hands in his booth at Heavy Hearts (in place of Pacifica) and Kurt at the Black Sapphire (in place of Dogtown from a roof).

A place still to take may have a line `<!-- shot: ... -->` saying where in the game to take it: a quest map pin's journal path that REDnode's `world_place` and `game_teleport` take (with its position), or a place on the map, or "No quest marker available". It shows in the person's checklist, and never reaches Chooms!. The pins were read from the game's journal on 2026-12-22.

## After adding images

1. Run `node tools/chooms/dossiers.mjs`. It makes every image at most 1440 pixels across, as WebP, in place (as the settings window does with a picked image). First it copies each original it changes outside the repo, to `Pictures\Chooms\` in your user folder, at the same path (`Pictures\Chooms\judy\portrait.png`); a copy already there is kept, and the new one gets a number (`portrait-2.png`). `--backup <folder>` picks another folder. It brings each person's checklist and the table below up to date, and says what is wrong: an image with no `.md`, two portraits, a folder that is not a person.
2. Check the changes with git and commit them.
3. Bring the owner's page **Chooms! Dossiers** (https://claude.ai/artifact/FuEGBdL4zT1yVheer13PC4, private) up to date: save it with the artifacts server's `read_file`, run `node tools/chooms/dossier-page.mjs <saved page>`, and publish the file back. It writes each person's list again from these folders (what is in, what is left, and where to take it), and keeps the owner's own ticks.

The zips (`tools/release/zip.mjs`, a test zip with `--draft`) build Chooms!'s `content/` from these folders (`dossiers.mjs --build`). Pictures set in the game's settings window can be copied in here with `node tools/chooms/export-content.mjs`.

*Shipping the pictures:* photo mode screenshots are fine to ship in a free mod (the user's decision, 2026-11-21: photo mode is built into the game, and its pictures are shared across the internet). Chooms! stays free and says it is not affiliated with CD Projekt RED.

## Progress

<!-- table: written by tools/chooms/dossiers.mjs -->
| Person | Portrait | Body | Places | To take |
|---|---|---|---|---|
| [Judy Alvarez](judy/README.md) | yes | yes | 3 | 0 |
| [Panam Palmer](panam/README.md) | yes | yes | 3 | 0 |
| [Jackie Welles](jackie/README.md) | yes | yes | 3 | 0 |
| [River Ward](river/README.md) | yes | yes | 2 | 0 |
| [Kerry Eurodyne](kerry/README.md) | yes | yes | 3 | 0 |
| [Viktor Vektor](viktor/README.md) | yes | yes | 2 | 0 |
| [Misty Olszewski](misty/README.md) | yes | yes | 2 | 0 |
| [Delamain](delamain/README.md) | yes | not needed (an AI) | not needed | 0 |
| [Johnny Silverhand](johnny/README.md) | yes | not needed (never posts) | not needed | 0 |
| [Rogue Amendiares](rogue/README.md) | yes | yes | 2 | 0 |
| [Regina Jones](regina/README.md) | yes | yes | 2 | 0 |
| [Wakako Okada](wakako/README.md) | yes | yes | 2 | 0 |
| [Padre](padre/README.md) | yes | yes | 1 | 1 |
| [Dakota Smith](dakota/README.md) | yes | yes | 2 | 0 |
| [Mr. Hands](hands/README.md) | yes | yes | 2 | 0 |
| [Dino Dinovic](dino/README.md) | yes | yes | 2 | 0 |
| [El Capitan](capitan/README.md) | yes | yes | 1 | 1 |
| [Hanako Arasaka](hanako/README.md) | yes | yes | 2 | 0 |
| [Kurt Hansen](kurt/README.md) | yes | yes | 2 | 0 |
<!-- /table -->

### Corporations and gangs

<!-- orgs: written by tools/chooms/dossiers.mjs -->
| Account | Kind | Profile picture |
|---|---|---|
| [Arasaka](arasaka/README.md) | Corporation | the game's logo |
| [Militech](militech/README.md) | Corporation | the game's logo |
| [Kang Tao](kangtao/README.md) | Corporation | the game's logo |
| [Biotechnica](biotechnica/README.md) | Corporation | yes |
| [Petrochem](petrochem/README.md) | Corporation | yes |
| [Trauma Team](traumateam/README.md) | Corporation | the game's logo |
| [Maelstrom](maelstrom/README.md) | Gang | the game's logo |
| [Tyger Claws](tygerclaws/README.md) | Gang | the game's logo |
| [The Mox](mox/README.md) | Gang | the game's logo |
| [Valentinos](valentinos/README.md) | Gang | the game's logo |
| [6th Street](sixthstreet/README.md) | Gang | the game's logo |
| [Voodoo Boys](voodooboys/README.md) | Gang | the game's logo |
| [Animals](animals/README.md) | Gang | the game's logo |
| [Aldecaldos](aldecaldos/README.md) | Gang | the game's logo |
| [Wraiths](wraiths/README.md) | Gang | the game's logo |
| [Scavengers](scavengers/README.md) | Gang | the game's logo |
| [Barghest](barghest/README.md) | Gang | the game's logo |
<!-- /orgs -->
