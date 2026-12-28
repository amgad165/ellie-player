# Ellie Pro Player: notes for whoever continues (person or Claude)

Consumer IPTV player for LG TVs, published by the owner as an individual seller (AmgadTech). Read `README.md` for the code and
`store/SUBMISSION.md` for the LG store. This file is the current state and the decisions behind it.
Step-by-step guides: `docs/1-start-at-home.md` (new PC, next steps), `docs/2-lg-review.md`, `docs/3-install-on-my-tv.md`, `docs/4-my-pc-streaming.md`, `docs/5-online-subtitles.md`.

## State on 2026-12-27
- Version **1.0.2** was **submitted to LG on 2026-12-24**; status "QA Request". The result appears in Seller Lounge (Applications).
  While it is in review, keep the demo list unchanged and the website online: LG's testers use them.
  The website was updated on 2026-12-27 on the owner's request (Ellie for PC 1.1.0, new logo, privacy policy); app 1.0.2 was tested with that PC program first.
  Three-month block: five rejections in a row, or a third submission with the same problems. So fix every listed reason before resubmitting.
- The final "Do you want to request QA?" pop-up only works in a normal browser, not in Claude's browser panel.
- Self-check list: 41 Pass on the owner's word (2026-12-24, "i have tested, pass all of them"), 12 N/A (the 11 in
  `store/tv-test-results.md` plus 23, adult content). Claude itself never saw video playback on a real TV.
- The owner chose to submit for **4K (UHD) TVs only**. LG gives a 1920x1080 package to UHD models only; Full HD models need a second
  package with resolution 1280x720.
- Version **1.6.0** is in this repository, **not uploaded** (it replaces 1.0.3, which was never sent): the Full HD package, plus new search,
  Home rows, saved lists, watch history, "Go to" in the player, longer reconnecting, the Arabic interface, a new logo, online subtitles, the player options, color themes and three layouts (see README). Upload only after LG answers about 1.0.2,
  and add LG's fixes first if it was rejected. Tested on the PC at both sizes, not on any TV. The video element moved out of `#stage`,
  because LG says no CSS transform may affect the video area; this also changes the 4K package, so try both on a TV if possible.
- Correction for the Self-check list: the app does have a parental PIN that hides adult categories of a playlist (Settings). Item 23 is N/A
  because the app and the demo contain no adult content, not because there is no PIN.
- "Try the demo" on the first page opens https://amgad165.github.io/ellie/test.m3u, so LG's testers and new users need no playlist.
  The list can be changed without a new app version: edit `tools/test-playlist.m3u`, copy it to `store/website/test.m3u`,
  and push it to the public repository `amgad165/ellie` (GitHub Pages).

## Decisions
- LG first, Egypt only. Free now; a cheap paid activation later (own website + Egyptian payment gateway). Samsung / Android TV later.
- Neutral player: no bundled channels, never sell or recommend IPTV subscriptions. Demo videos must be free to use.
- webOS 4.0+ (Chromium 53): plain ES2015, no build step, no app dependencies.
- App id `com.ellieplayer.app` can never change after publishing.
- Never commit a real IPTV login. Never give one to LG.

## After changing the app
1. Raise the version in `src/appinfo.json`, `src/js/config.js` and `package.json` (twice).
2. Run `npm test` (includes the Full HD size), then `npm run package`: it makes two files, `uhd_1920x1080` and `fhd_1280x720`.
   Upload both in File Upload. If screens changed: `tools/make-ux-doc.ps1` (needs PowerPoint).
3. In Seller Lounge use the **Modify** button of the file's row in File Upload, then update Service Info (version) and Test Info (document).
   LG clears the Self-check list when the version changes.

## Things to know about 1.6.0
- Copies of a movie are joined only when the name and also the poster or the rating agree: different films share names (The Karate Kid).
- `npm test` rewrites `store/screenshots`. The pictures in Git belong to the submitted 1.0.2: do not commit new ones before 1.6.0 is sent.
- **Texts:** write every text as `T('English text')`, with `{0}` for values, and add the Arabic to `src/js/i18n.js`; `tools/test-arabic.js` fails when one is missing.
  Whole sentences only, never pieces joined with +. The Arabic was written by Claude: a native speaker should read it once.
- **Arabic layout:** `src/css/app-rtl.css` is made from `app.css` by `node tools/make-rtl.js` (run it after every change of app.css; `npm run package` does it too).
  Start a rule's body with `/* ltr */` to keep it unmirrored. In lists and `Nav.move`, left = start of the line, right = its end; the player timeline always runs left to right.
- **Name and logo:** the owner renamed the app from Ellie Player to **Ellie Pro Player** on 2026-12-28 (1.6.0) and chose the pink "Ribbon" logo. The app id stays
  `com.ellieplayer.app` (LG ties the app to it), and OpenSubtitles still gets the registered name `Ellie Player`. The PC program is still called Ellie for PC.
  The logo is drawn in three places with the same numbers: `tools/make-icons.js` (icons, `store/logo.svg`), `IPTV.look.logo()` and the moving parts in
  `#loader-logo` (`app.css`). Its colors are the same in every theme.
- **Loading screen:** `#loader.boot` in `index.html`, taken away by `endBoot()` in `app.js` when the lists are there (1.3 to 6 seconds). It moves only with
  transform and opacity. Tests wait for it with `started` in `tools/harness.js`.
- **CSS names are global:** in 1.5.0 a new `.info` moved the channel name in the player. Search all of `src/js` for a class name before using it.
- **Store pictures** use the normal colors, also at Christmas (`PLAIN` in the harness).
- **Online subtitles** (`subtitles.js`, screens in `player.js`): hidden until `config.js` has the OpenSubtitles key (`docs/5-online-subtitles.md`). Order of the search: exact file (PC videos only: reading a
  provider's file would use the only allowed connection), TMDB number of the provider, name and year, name. Saved subtitles are in IndexedDB. `tools/test-subtitles.js` uses a stand-in on port 5197:
  tests must never call the real service.
- **Channel changing:** when the account allows one device, a refused channel is tried again for up to 14 seconds after leaving the last one (`handover()` in `player.js`).
- **Player options** (`openOptions()` in `player.js`): every choice is a panel made with `openRows()`; settings go through `Store.settings()`, which returns a fixed list: add new ones there.
- **BACK in the player** (owner's rule, 2026-12-28): with the bar on the screen, whatever is going on in it, the first BACK only hides it; without the bar BACK leaves (`backKey()`). Tests leave with `leave()` from `harness.js`.
- **Themes** (`look.js`, lists of variables at the top of `app.css`): never write a fixed color for backgrounds, accents or the focus; use the variables (`--ink-rgb` and others for transparent ones). Christmas is on by itself from December 20 to January 7 (owner's wish, 2026-12-28) unless another color is picked in that time (`xmasSkip` = year). Tests depend on the date only through `IPTV.look.season`.
- **Christmas pictures** (owner's design, 2026-12-28: elegant, a real tree, snow that stands still): `src/xmas`, made by `node tools/make-xmas.js`, used only from `app.css` (block "Christmas"), so other
  themes never load them. Nothing may move: falling snow kept the processor busy all the time. Cinema Home has the tree at the edge (in the middle it hid faces on wide pictures) and the poster beside it, Classic has it under
  the menu, Simple only the ornaments; lists have no tree. The loading screen has all of it.
- **Layouts:** Cinema (default, must stay as it is), Classic (menu at the side, lists of names, `Info` panel) and Simple (few large buttons). `Content()` in `home.js` decides what Home shows for all three; `Browse()` has the variants of the lists. After a change of a screen run `tools/test-look.js`: it opens every screen in every layout, also in Arabic. LEFT opens the side menu, RIGHT returns (`nav.js`).
- **Picture shape:** `placeVideo()` gives `#video` the shape of the film, because the TV ignores `object-fit`. `freeze()` uses the same box.
- **Past programs:** only Xtream channels with `tv_archive`. They play as `kind: 'vod'` with `o.past` = the live options; BACK or the end returns to the channel. Nothing is saved for them.
- **Ellie for PC 1.1.0** adds `/ellie/frame` (a picture every 10 seconds, made by Windows; formats Windows cannot read give 404 and the TV stops asking), `/ellie/details` (formats read from
  MKV and MP4 headers) and .ass/.ssa/.sub. The TV app also works with the old 1.0.0, without these.
- `tools/test-options.js` checks all of this. CSS class names are global: `.pic` is the poster picture.
- Large lists are saved in IndexedDB (`library.js`) and drawn only where visible (`list.js`). Never draw a whole list.

## What LG TVs allow in the player (researched 2026-12-27)
- Playback speed: LG's documentation says speeds other than 1.0 are not supported, and its staff say there is no sound then. Do not offer it.
- `object-fit` does not work on the video; other LG apps size the video element itself. Reports differ per TV: some show wide films stretched. Done in `placeVideo()`; check Original, Zoom and Stretch on a real TV.
- DTS sound: LG support says no on 2020 TVs; the webOS 6 list has DTS in MKV. TrueHD, Opus, FLAC and Vorbis are not in the MKV list. The app explains it for PC videos.
- Audio tracks: `audioTracks[i].enabled` works from webOS 3.0; LG warns that the sound is muted when no track is enabled.

## Open
- The owner wants 1.6.0 to replace 1.0.2 at LG (2026-12-28): cancel the review while it says "QA Request", then send 1.6.0. At the same time put
  `store/website/` online (new name, logo, Ellie for PC 1.1.1); before that the website must keep matching 1.0.2
- 2026-12-28: the owner tested 1.4 on their own TV at home and it "worked well" (no details: which parts, which TV model). New since then and not yet seen on a TV: the BACK rule, themes, Christmas, Classic and Simple
- Themes and layouts were never seen on a real TV
- Player options never seen on a real TV: picture shapes with a wide film, switching audio, past programs with a real provider, preview pictures from a real PC with large MKV files
- Online subtitles: key added and one real search and download done on the PC on 2026-12-27; not tried on a TV. The service refuses headless Chrome (its user agent), so check the real service in a normal browser. The new privacy policy is online. Before the upload add the credit to the store description
- Wait for the LG review result (about January 7 to 14, 2027); meanwhile test 1.6.0 on a real TV (`docs/3-install-on-my-tv.md`)
- Upload 1.6.0 with both packages after LG answers; the UX document, the store pictures and the store icon (`store/icon-400.png`) must be remade or replaced for 1.6.0, add Arabic as a language, and the privacy page must
  say that lists, history and searches are saved on the TV (online since 2026-12-27)
- Smoothness, memory use and the "last picture stays" effect of 1.6.0 were only seen on a PC, never on a TV
- LG account country should be Egypt (the site showed GB); search the name "Ellie" in the LG store and trademarks
- Real Xtream login tested on 2026-12-27 in the browser on the PC (user typed the login): account, 12,663 channels, 20,300 movies, 8,501 series and series details load; 2 of 4 channels (m3u8) and 4 of 4 movies (mp4, mkv) played. One series episode failed: it is an MPEG-TS file named .mp4, which Chrome on a PC cannot play; not tried on a TV. Never write the login or server here.
- Not tested: a real Xtream login on a TV, series episodes playing, My PC on a real TV, Ellie for PC behind the Windows firewall prompt
- Ellie for PC is not code-signed, and its window is English only. Paid activation.
