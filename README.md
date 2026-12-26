# NextTwig

A calm personal focus space that turns goals into small quests, with a quest map, focus timer, thought parking, daily planner, and reflection tools.

## Run

Serve this folder with any static web server, for example `python3 -m http.server 8000`, and open http://localhost:8000. No build step, dependencies, or API keys are required.

## GitHub Pages

In repository Settings → Pages, select **Deploy from a branch**, then **main** and **/ (root)**.

## Themes

Tap **Theme** at the top of the page to switch between Garden (the default), Quest trail, Night sky and Sudoku. Only colours, fonts and shapes change; every feature works the same. Choosing Sudoku also opens the Grid view. The choice is saved with your notes, so it is in backups and syncs to your other devices. The code is in `themes.js` and `themes.css`.

## Grid view

**Map | List | Grid** above the quests changes how they are laid out. Grid is a 9 by 9 sudoku-style planner: your main goal in the center, 8 main quests around it, and a 3 by 3 block for each quest with its steps. It uses the same quests as the map, in any theme. With more than 8 quests or steps, Previous and Next show the rest. On a phone, tap a block in the small picture to open it. The code is in `grid.js`.

## Add a plan

**Add a plan** at the bottom of the page takes a plain text plan, pasted or from a file, and adds it to your quests without replacing anything. Put each main quest on its own line with its steps under it as `- step`, or `- [x] step` if it is done. A first line `Goal: ...` names your main goal if you have not named one. Quests with the same name only get the steps they are missing. The code is in `addplan.js`.

## Sync between devices

Tap **Sign in to sync** at the top of the page, type your email and open the sign-in link on the same device. Your notes then save to your Supabase account (project `nexttwig`) a moment after each change and load on every device you sign in on. The browser copy stays as an offline cache, so NextTwig still works without a connection. The page uses only the publishable key; row level security keeps each person's row private to them. The code is in `sync.js`.

In Supabase, Authentication > URL Configuration must have the Site URL set to the live site address, or the sign-in link opens the wrong page.

## Your saved progress

Notes and progress stay in the browser on each device. A new website address has separate storage. Use **Export backup** on the original NextTwig site, then **Restore backup** on the new site to transfer your data. Never commit your backup files to the repository.

## Source

Copied from the existing ChatGPT Site, source commit `0b436307488c29219a51c225efbfda5c78c0ef40`. Application files are unchanged.

## Steps under a main quest

- Each new main quest starts folded on the map and shows only its next unfinished step. Tap "+ N more" to see the rest. "− Hide" hides all of its steps, and "+ N hidden" shows them again. To add a step, use "+ Add branch" under More options. The map remembers which quests you left open, and this syncs to your other devices when you are signed in.
- Once a quest has more than 5 steps, adding another shows a gentle note. You can make that step its own main quest, park it as a thought, or keep it. It never stops you adding.
