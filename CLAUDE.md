# Notes for Claude

The wall is a kitchen display: an old iPad in a printed frame, upright, always on, shared by two people. The same link on a phone shows a phone version. This repo is public, so never write personal details, keys, tokens or anything from the lists into it, a commit or a pull request.

## When a request comes from the wall

Requests are spoken and short. Words may be misheard, so go by what makes sense for this app ("cloud" is usually "Claude").

1. Make the smallest change that does what was asked. Keep everything else as it is.
2. Work on a `claude/` branch and open one pull request to `main`. Never push to `main`, merge, or turn on auto-merge. The owner approves on GitHub, and merging puts it live.
3. Title the pull request in plain words, like "Make the calendar numbers bigger". In the description say what changes on screen, how you checked it, and anything the owner has to do, in a few short sentences for someone reading on a phone.
4. If a request is unclear, make the most sensible version and say what you assumed. If it is outside this app, needs an account or a key, or would break a rule below, change nothing and say so in your last message.

## How it is built

Plain HTML, CSS and JavaScript, no build step, hosted on GitHub Pages from `main`.

- `app.js` pages, buttons, idle screen, phone version. `app.css` all styles; the Home layout is near the end.
- `store.js` saves on the device first, then to Supabase (`items` table: id, kind, data). Newest edit wins.
- `feeds.js` weather (Open-Meteo) and pictures (Are.na). `match.js` colors from a picture. `sky.js` time of day.
- `voice.js` with `supabase/functions/voice/index.ts` speaking to it. Changes to that function do nothing until the owner pastes it into Supabase, so say so in the pull request.
- `sw.js` offline copy. A new file must be added to its list, to `newer()` in `app.js`, and to `index.html`.
- `match.html` is only a test page.

The iPad is about 1024 x 1366 CSS pixels at 2x, Safari on iPadOS 16. Avoid anything newer than that. It is slow: no blur, no large animations.

## Rules for the look

- Plain and Swiss. White text only, Switzer 400 and 600, square corners, see-through black boxes on a background made from the picture. Text must stay easy to read on any picture.
- Home: the picture fills the top with no gaps, and four boxes sit below. Edges 24, gaps 16, rows 44. Section names are semibold and clearly bigger than what is in them; dates are dimmer.
- Everything important shows on Home without tapping. No bottom navigation.
- At night only dark pictures, and nothing that moves. Never fully black on a schedule; very dim from 3:00 to 7:30.
- Pictures come only from the Are.na channels in `config.js` and the owners' own photos. Nothing historical.
- Are.na allows 30 requests a minute and no bulk reading. Keep to the limiter in `feeds.js`.
- Each day has a tiny x or o. Storm days show a line in its place.
- Short plain words on screen. No em dashes.
- Every list can be added to, changed and deleted by hand and by voice.

## Checking

`node --check` every changed script. Serve the folder with `python3 -m http.server` and look at it with Playwright at 1024 x 1366 and, with `?phone`, at 390 x 844. Are.na, the weather and Supabase are usually out of reach, so answer those calls with made-up data, and override `config.js` with an empty `url` so the app runs without signing in. Check a busy Home, an empty one and night.
