# Ellie Player: notes for whoever continues (person or Claude)

Consumer IPTV player for LG TVs, published by the owner as an individual seller (AmgadTech). Read `README.md` for the code and
`store/SUBMISSION.md` for the LG store. This file is the current state and the decisions behind it.
Step-by-step guides: `docs/1-start-at-home.md` (new PC, next steps), `docs/2-lg-review.md`, `docs/3-install-on-my-tv.md`, `docs/4-my-pc-streaming.md`.

## State on 2026-12-27
- Version **1.0.2** was **submitted to LG on 2026-12-24**; status "QA Request". The result appears in Seller Lounge (Applications).
  While it is in review, keep the demo list and the website online and unchanged: LG's testers use them.
  Three-month block: five rejections in a row, or a third submission with the same problems. So fix every listed reason before resubmitting.
- The final "Do you want to request QA?" pop-up only works in a normal browser, not in Claude's browser panel.
- Self-check list: 41 Pass on the owner's word (2026-12-24, "i have tested, pass all of them"), 12 N/A (the 11 in
  `store/tv-test-results.md` plus 23, adult content). Claude itself never saw video playback on a real TV.
- The owner chose to submit for **4K (UHD) TVs only**. LG gives a 1920x1080 package to UHD models only; Full HD models need a second
  package with resolution 1280x720.
- Version **1.1.0** is in this repository, **not uploaded** (it replaces 1.0.3, which was never sent): the Full HD package, plus new search,
  Home rows, saved lists, watch history, "Go to" in the player and longer reconnecting (see README). Upload only after LG answers about 1.0.2,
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

## Things to know about 1.1.0
- Copies of a movie are joined only when the name and also the poster or the rating agree: different films share names (The Karate Kid).
- `npm test` rewrites `store/screenshots`. The pictures in Git belong to the submitted 1.0.2: do not commit new ones before 1.1.0 is sent.
- Large lists are saved in IndexedDB (`library.js`) and drawn only where visible (`list.js`). Never draw a whole list.

## Open
- Wait for the LG review result (about January 7 to 14, 2027); meanwhile test 1.1.0 on a real TV (`docs/3-install-on-my-tv.md`)
- Upload 1.1.0 with both packages after LG answers; the UX document and the store pictures must be remade for 1.1.0, and the privacy page must
  say that lists, history and searches are saved on the TV (change the public website only after the review)
- Smoothness, memory use and the "last picture stays" effect of 1.1.0 were only seen on a PC, never on a TV
- LG account country should be Egypt (the site showed GB); search the name "Ellie" in the LG store and trademarks
- Real Xtream login tested on 2026-12-27 in the browser on the PC (user typed the login): account, 12,663 channels, 20,300 movies, 8,501 series and series details load; 2 of 4 channels (m3u8) and 4 of 4 movies (mp4, mkv) played. One series episode failed: it is an MPEG-TS file named .mp4, which Chrome on a PC cannot play; not tried on a TV. Never write the login or server here.
- Not tested: a real Xtream login on a TV, series episodes playing, My PC on a real TV, Ellie for PC behind the Windows firewall prompt
- Ellie for PC is not code-signed. Arabic interface. Paid activation.
