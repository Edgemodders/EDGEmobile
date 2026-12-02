# Drawn marks

Profile pictures drawn for Chooms! where the game has no logo to read (docs/design.md, "Logos from the game"): Biotechnica's faction record names none, and Petrochem has no record. Each is an original drawing in the spirit of the company's look, not a copy of a logo.

| File | Account | Used as |
|---|---|---|
| `biotechnica.svg` | Biotechnica | `chooms/dossiers/biotechnica/portrait.webp` |
| `petrochem.svg` | Petrochem | `chooms/dossiers/petrochem/portrait.webp` |

To change one, edit the SVG, then write it again as the dossier's `portrait.webp`, 1024 pixels across at WebP quality 90 (what `tools/chooms/dossiers.mjs` makes), for example with `sharp` from `tools/chooms/node_modules`.
