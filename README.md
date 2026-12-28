# Ellie Pro Player (LG webOS)

A "bring your own playlist" IPTV player for LG TVs, similar to IPTV Smarters. The user enters the
Xtream Codes login (server, username, password) or the M3U link they got from their IPTV provider.
The app then organizes Live TV, Movies and Series and plays them. **The app ships no content.**

## Features (v1.4)
- Xtream Codes login (account status and expiry) and M3U playlists; several saved playlists
- Live TV: categories, channel list, guide panel, favorites (yellow key); in the player: OK = channel list over the video, ▲▼ / CH+/- zapping, number keys
- Movies: poster grid, details (plot, year, genre, rating, cast), 4K / HD choice, resume / play from start, watched marks, favorites
- Series: seasons → episodes, resume per episode, next-episode countdown, episode list in the player
- Search while typing, with an English / Arabic keyboard: ignores word order, symbols and small typing mistakes; recent searches
- Player: 10-second jumps, faster while holding a key; number keys jump to 0-90 %; Up opens "Go to" with a stop every few minutes; audio/subtitle choice when the TV reports tracks,
  automatic reconnect for up to 5 minutes (last picture stays, continues at the same second), and error messages with a next step
- Player options (Options button, or Right on a channel): picture shape (Original, Zoom, Stretch), audio language remembered for the next videos, subtitle style, sleep timer, repeat, video details
- Live TV: 0 goes to the last channel and back; past programs when the Xtream provider keeps them
- My PC: videos from Windows PC folders through Ellie for PC (`pc/`): found on the network by itself, 6-digit pairing code, thumbnails, .srt/.vtt/.ass/.ssa/.sub subtitles, preview pictures on the timeline, resume
- Online subtitles from OpenSubtitles.com in Arabic and English for movies, episodes and PC videos: exact match by file for PC videos, timing correction, kept on the TV (needs a key, see `docs/5-online-subtitles.md`)
- Categories a provider names in two languages show only the half in the language of the app
- Home: Continue watching, favorite and recent channels, new movies and series, top rated, recently watched
- Lists are saved on the TV: the app opens at once and updates in the background; sections reopen where the user left them
- Appearance (Settings): seven color themes (Christmas comes by itself from December 20 to January 7) and three layouts: Cinema, Classic (side menu and lists), Simple (few large buttons)
- English and Arabic, mirrored from right to left; follows the TV language, or choose it on the first page or in Settings
- Settings: live format (HLS `.m3u8` / MPEG-TS `.ts`, with automatic fallback), adult categories hidden until a parental PIN is entered
- Remote: arrows/OK/BACK (461), media keys, and Magic Remote pointer (hover + click)
- Runs on webOS 4.0+ (2018 TVs): plain ES2015, no build step, no dependencies in the app

## Project layout
```
src/            the packaged app (this folder becomes the .ipk)
  appinfo.json  webOS manifest. Change "id" before the first store submission; it can't change later
  js/i18n.js    English and Arabic texts; css/app-rtl.css is made by tools/make-rtl.js
  js/api.js     Xtream + M3U sources (same interface)
  js/pc.js      finds, pairs with and reads the PC; js/pc-screens.js is its page
  js/nav.js     remote-control spatial navigation
  xmas/         still pictures of the Christmas theme (node tools/make-xmas.js)
  js/look.js    color themes, Christmas dates, layouts and the logo
  js/player.js  full-screen player and OSD
  js/library.js lists saved on the TV, name clean-up, search
  js/subtitles.js  online subtitles: search, sign-in, download, saved ones
  js/list.js    long lists and grids: draws only what is visible
  js/home.js, js/search.js   Home and Search; js/screens.js has all other screens
  js/app.js     screen stack, key handling, login flow
  fonts/        Figtree (SIL Open Font License, see OFL.txt)
pc/             Ellie for PC: Server.cs (library + HTTP server), Program.cs (window, tray), build.js
tools/          dev-only: dev server with CORS proxy, icon generator, test playlist
```

## Set up a new PC (Windows)
1. Install [Git](https://git-scm.com/download/win), [Node.js](https://nodejs.org) 22 or newer (LTS) and Google Chrome.
2. `git clone https://github.com/amgad165/ellie-player` (private: sign in to GitHub when asked), then `cd ellie-player`.
3. `npm install`, then `npm run dev` and open http://localhost:5180. `npm test` runs all checks (a few minutes, needs internet).
4. `npm run package` makes the TV app (one file for 4K TVs, one for Full HD TVs) and `npm run build-pc` makes Ellie for PC; both go to `out/`, which is not in Git. The latest finished files are in `release/`.

Current state, decisions and open work: `CLAUDE.md`.

## Develop in the browser
```
npm install
npm run dev        # http://localhost:5180, use the arrow keys, Enter and Esc (= BACK)
```
Test M3U link: `http://localhost:5180/test.m3u` (public test streams).
In the browser, API calls go through `/proxy` because of CORS. On the TV the app calls servers directly.

## Run on an LG TV
1. On the TV, install **Developer Mode** from the LG Content Store, sign in with your LG developer account, and turn on Dev Mode and Key Server.
2. Register the TV once: `npx ares-setup-device` → add, name it `tv`, enter its IP, then `npx ares-novacom --device tv --getkey` with the passphrase shown on the TV.
3. `npm run package` → `npm run install-tv` (on a Full HD TV: `npm run install-tv-fhd`) → `npm run launch-tv` (debug with `npm run inspect-tv`).

## Store submission
Everything for LG Seller Lounge is in `store/`; start with `store/SUBMISSION.md`.
`npm test` runs every check, three at a time. `tools/screenshots.js`: main checks, and remakes the store screenshots; `test-look.js`: themes and layouts; `test-player.js`: series, TV guide,
errors; `test-smart.js`: search, saved lists, long lists; `test-watch.js`: "Go to", reconnecting, history.
`npm run build-pc` builds `out/EllieForPC.exe` (uses the C# compiler that is part of Windows); check it with
`node tools/test-pc.js` (program alone) and `node tools/test-mypc.js` (with the TV app). It is not code-signed yet.
Branding: `src/js/config.js`, `src/appinfo.json`, `<title>` in `src/index.html`, `tools/make-icons.js`.
