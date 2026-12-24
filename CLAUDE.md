# Ellie Player: notes for whoever continues (person or Claude)

Consumer IPTV player for LG TVs, published by the owner as an individual seller (AmgadTech). Read `README.md` for the code and
`store/SUBMISSION.md` for the LG store. This file is the current state and the decisions behind it.
Step-by-step guides: `docs/1-start-at-home.md` (new PC, next steps), `docs/2-lg-review.md`, `docs/3-install-on-my-tv.md`, `docs/4-my-pc-streaming.md`.

## State on 2026-12-24
- Version **1.0.2** was **submitted to LG on 2026-12-24**; status "QA Request". The result appears in Seller Lounge (Applications).
  While it is in review, keep the demo list and the website online and unchanged: LG's testers use them.
  Three-month block: five rejections in a row, or a third submission with the same problems. So fix every listed reason before resubmitting.
- The final "Do you want to request QA?" pop-up only works in a normal browser, not in Claude's browser panel.
- Self-check list: 41 Pass on the owner's word (2026-12-24, "i have tested, pass all of them"), 12 N/A (the 11 in
  `store/tv-test-results.md` plus 23, adult content). Claude itself never saw video playback on a real TV.
- The owner chose to submit for **4K (UHD) TVs only**. LG gives a 1920x1080 package to UHD models only; Full HD models need a second
  package with resolution 1280x720.
- Version **1.0.3** is ready in this repository, **not uploaded**: it adds the Full HD package. Upload only after LG answers about 1.0.2,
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

## Open
- Wait for the LG review result (about January 7 to 14, 2027); meanwhile test 1.0.3 on a real TV (`docs/3-install-on-my-tv.md`)
- Upload 1.0.3 with both packages after LG answers; the UX document must be remade for 1.0.3
- LG account country should be Egypt (the site showed GB); search the name "Ellie" in the LG store and trademarks
- Not tested: a real Xtream Codes login, My PC on a real TV, Ellie for PC behind the Windows firewall prompt
- Ellie for PC is not code-signed. Arabic interface. Paid activation.
