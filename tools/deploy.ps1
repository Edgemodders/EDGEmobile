<#
.SYNOPSIS
  Retired on 2026-12-26: it no longer copies anything into the game.

.DESCRIPTION
  This script mirrored EDGEmobile, EDGEphone and Chooms! into the game folder. The owner's rule
  of 2026-12-26 (after the game folder was emptied on 2026-12-20) keeps every script from
  writing there: the game folder, its October copy and EDGEdeck's library are only ever places
  a script reads. The owner's answer of the same day: put the packages in EDGEdeck's library as
  mods, and let EDGEdeck deploy them.

  Instead:
    node tools/release/zip.mjs --draft            release\EDGEmobile-<v>-draft.zip and Chooms-<v>-draft.zip
    node tools/release/zip.mjs sample --draft     release\NightCityNow-<v>-draft.zip (the sample app)
  Then add the zips to EDGEdeck's library and deploy with EDGEdeck (the owner, or a session on
  the owner's word).
#>
param(
    [string] $GameDir = ''
)

throw "tools\deploy.ps1 is retired (2026-12-26): scripts no longer write into the game folder. Build the zips with 'node tools/release/zip.mjs --draft' (and 'sample --draft' for Night City Now), then add them to EDGEdeck's library and deploy with EDGEdeck."
