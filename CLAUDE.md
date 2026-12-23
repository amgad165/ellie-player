# Ellie Player: notes for whoever continues (person or Claude)

Consumer IPTV player for LG TVs, published by the owner as an individual seller (AmgadTech). Read `README.md` for the code and
`store/SUBMISSION.md` for the LG store. This file is the current state and the decisions behind it.

## State on 2026-12-23
- Version **1.0.2**. The LG Seller Lounge draft holds it completely, except the **Self-check list** and **Submit**. Not submitted yet.
- The form saves the Self-check list only when all 53 items are answered. 11 are N/A; `store/tv-test-results.md` lists them and what was
  really seen on a TV: app 1.0.1 opened on LG's remote webOS 25 TV; video playback was **never seen on a real TV**.
  Do not enter Pass for something nobody has seen working. The owner decided on 2026-12-23 not to book the remote TV again.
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
2. Run `npm test`, then `npm run package`. If screens changed: `tools/make-ux-doc.ps1` (needs PowerPoint).
3. In Seller Lounge use the **Modify** button of the file's row in File Upload, then update Service Info (version) and Test Info (document).
   LG clears the Self-check list when the version changes.

## Open
- Self-check list and Submit
- LG account country should be Egypt (the site showed GB); search the name "Ellie" in the LG store and trademarks
- Not tested: a real Xtream Codes login, My PC on a real TV, Ellie for PC behind the Windows firewall prompt
- Ellie for PC is not code-signed. Arabic interface. Paid activation.
