# Street Log, step by step

Street Log as it stands at the end of each step of EDGEphone's tutorial ("Tutorial: a mini phone app" in the EDGEmodders wiki). The finished app is `samples/street-log/`. EDGEmobile's checks load every step (`node tests/run.mjs apps`).

| Folder | The end of | What it adds |
|---|---|---|
| `step-02/` | Step 2: the manifest and the icon | The icon on the home screen; `index.html` is empty. No package yet |
| `step-03/` | Step 3: the page | `index.html` and `app.css`; `app.js` is empty. No package yet |
| `step-04/` | Step 4: the package | The package: `rednode-app.json`, `mod.mjs` (notes kept, no time), `service.mjs`. `app.js` is still empty |
| `step-05/` | Step 5: the script | `app.js`: writing and listing notes ("no time") |
| `step-06/` | Step 6: Night City's time | `mod.mjs` reads the game's time for each note |
| `step-07/` | Step 7: live on both screens | `mod.mjs` sends `notes` news; `app.js` hears it and reads again when shown |
| `step-08/` | Step 8: a badge | The badge for notes from a real phone; `looked` in `service.mjs` and `app.js` |
| `step-09/` | Step 9: finishing touches | "before a save was loaded" for a note with no time. The same as `samples/street-log/` but for two comments in `mod.mjs` |

## Installing one step

In the game folder, under `red4ext/plugins/REDnode/`:

| From the step's folder | To |
|---|---|
| `mobile/` | `mobile-apps/street-log/` |
| `rednode/` (steps 4 to 9) | `apps/street-log/` |

Take out the folders of any step installed before, so only one Street Log is there. Steps 2 and 3 have no package: leave `apps/street-log/` out. From step 4, switch **Street Log** on in REDnode's Mod Manager. The notes are kept in `%APPDATA%\@rednode\overlay\packages\street-log\notes.json`, outside the game folder, so they stay from one step to the next; delete that file for an empty list.
