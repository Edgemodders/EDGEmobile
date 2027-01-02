# Chooms! changelog

What changed in each Chooms! release, for players. Chooms! is released on its own, on GitHub only (it needs paid services, which stay off Nexus Mods); each release takes its notes from its section here. It needs EDGEmobile.

How to keep it (the Edgemodders convention):

- With each change a player would notice, add a line under **Unreleased**, in its group: **New**, **Changed**, **Fixed** or **Other**. One change per line.
- Before a release, rename **Unreleased** to `## <version> (<date>)` and start a new empty **Unreleased** above it.
- With the rename, write the section's **Nexus summary** under its heading: an HTML comment that starts `<!-- nexus` and ends `-->`, with one short plain line per change a player would notice, each starting `New:`, `Changed:`, `Fixed:`, `Removed:`, `Other:` or `Needs:`, at most 120 characters and 12 lines, no markdown. Nexus shows each line as one entry in a small text field and cannot edit a changelog once posted, so write them for a player skimming. The comment hides it on GitHub and the docs site; the release workflow posts it with a "Full changelog" link and stops if it is missing or breaks a rule (EDGErepo's README, "Nexus changelogs"). `node tools/release/notes.mjs <version> --changelog docs/chooms/changelog.md --nexus` prints it, or says what is wrong.
- Links are full URLs, since the same text goes to GitHub.

## Unreleased

### New

- Chooms!, Night City's social feed, on EDGEmobile's phone: the feed, posts and comments, likes, profiles, Follow, Choom Requests to accept, messages with your chooms, search, and posts of your own.
- Your feed belongs to the playthrough you play. Loading an older save of it takes the feed back to that point.
- A settings window on the PC: how often people and corporations post, and for each person a portrait (their face), a body image (head to toe, for photos of them doing something) and the places where their photos are taken. Images are chosen in the window itself, from your Steam screenshots, Pictures or any folder, so nothing opens behind the game, and are kept at most 1440 pixels across.
- Chooms! can come with pictures and places for its people, yours to change; **Reset to default** brings a person's back. Corporations and gangs can come with a profile picture.
- People post in the mood of where their story is now, and how long ago it happened: no jokes from Judy while she grieves, with the mood softening as game weeks pass. The second check also throws away a post whose tone does not fit.
- Photos at people's places are spaced out: a setting for the fewest game days between a person's photos (1 by default), and never the same place twice running, so no one seems to fast travel around the city.
- Delamain, an AI, has only his portrait in the settings window: his face on his cabs' screens. He has no body image or places, so his photos will be that face, changed to fit what he posts.
- Chooms! follows your save's story: only people V has met show in the feed and in search, and someone who has died in your story is marked **Remembered**, with their old posts and messages kept and no new messages. Read from the game's journal each time you load a save.
- Search starts with everyone you know, people first, then corporations and gangs, and narrows the list as you type.
- **Share** on each post, on your real phone: the post as a picture in the Chooms! look, ready for TikTok, Instagram, Facebook or any app your phone shares to.
- A **Story** tab in the settings window shows what Chooms! read from your save: V's lifepath, how far the story has come, who V has met, and how many knowledge cards each person has for that save.
- Knowledge cards for the main cast, the fixers, Delamain, Hanako and Kurt Hansen: what each knows and feels at each point of the story, so they never post about what has not happened yet in your save.
- Two more fixers: Dino Dinovic (City Center) and El Capitan (Santo Domingo).
- The gangs of Night City have accounts: Maelstrom, the Tyger Claws, the Mox, the Valentinos, 6th Street, the Voodoo Boys, the Animals, the Aldecaldos, the Wraiths, the Scavengers and the Barghest.
- People post by themselves: the cast V has met, the story figures you follow, Delamain, the corporations of V's district and, now and then, one of its gangs, each in their own voice and only about what has happened in your story. Written by REDagent with your Anthropic key; each post costs a little.
- People comment on each other's posts, and answer yours: when you post or comment, the people who follow V reply within a minute or two.
- The cast follow V once you have met them, and send you a Choom Request when your story reaches the right point, one at a time.
- Likes grow on posts over game time.
- Gangs remember a fight with V for three game days: they post more in their district, and may call out the merc who did it.
- Two checks against spoilers: names from later in the story, and a quick read by a cheaper model. A post that fails is written again. A few names from the endings may never be said at all.
- Johnny Silverhand, once your story puts him in V's head (Playing for Time). He never posts: he comments under V's posts and others' posts in your feed, and answers when you reply to him. Only V sees what he says, set apart in cyan italics and marked "Only you can see this"; no one else counts, likes or answers it. A setting for how often he speaks (25% by default), and his own knowledge cards, so he never tells what comes next.
- The gangs and corporations show their logos as the game shows them, read from your own game through REDbridge the first time (the Mod Manager's **Get REDbridge**, then allow Chooms! to use it). Biotechnica and Petrochem, which the game has no logo for, have marks of their own. Without REDbridge their initials show; the settings window's **Story** tab says why, with **Read the logos again**.
- Photo posts: people post selfies at their places and photos of themselves doing something there, and Delamain his face, made from their portrait, body image and place by an image model with your own key: Nano Banana 3 or Nano Banana Pro (your Google Gemini key) or GPT Image 2.6 (your OpenAI key), picked in the settings window. Each picture costs a few cents, counted against the same daily cap; a photo post that cannot get its picture posts as text.
- The settings window's choices (the models, who posts) use REDnode's own dropdown, which opens in the game.
- The settings window's Posting tab says why nothing posts, or when the next check is; **Post now** to try it; today's spending against a daily cap ($2 unless you change it), and a log of what was asked and what it cost.

### Other

- Needs EDGEmobile 0.1.0, REDnode 0.73.1 and REDagent 0.4.6 or later. REDagent has a daily limit of its own for each mod, which you can raise in REDagent's Mods view. REDbridge is optional, for the logos.
