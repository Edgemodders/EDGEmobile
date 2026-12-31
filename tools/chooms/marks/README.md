# Drawn marks

Profile pictures drawn for Chooms! where the game has no logo to read, or one too small to read (docs/design.md, "Logos from the game"): Biotechnica's faction record names none, Petrochem has no record, the Scavengers' record names none (EDGEweb's C3 run, 2026-12-31: "14 of 15"), and Kang Tao's logo is a wide wordmark, a thin unreadable line at profile size (the same run; the user chose drawn marks for both on 2026-12-31). Each is an original drawing in the spirit of the group's look, not a copy of a logo. An account with a bundled picture is not read from the game or counted in the Story tab's "N of M".

| File | Account | Used as |
|---|---|---|
| `biotechnica.svg` | Biotechnica | `chooms/dossiers/biotechnica/portrait.webp` |
| `petrochem.svg` | Petrochem | `chooms/dossiers/petrochem/portrait.webp` |
| `scavengers.svg` | Scavengers | `chooms/dossiers/scavengers/portrait.webp`: a saw blade of black scrap on rust, a wedge cut out |
| `kangtao.svg` | Kang Tao | `chooms/dossiers/kangtao/portrait.webp`: a red square seal on black with a bold K |

To change one, edit the SVG, then `node tools/chooms/marks/render.mjs <id>` writes it again as the dossier's `portrait.webp`, 1024 pixels across at WebP quality 90 (what `tools/chooms/dossiers.mjs` makes); `--preview <file.png>` writes a 64-pixel copy too, to see it at profile size.
