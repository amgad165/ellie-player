# Submitting to the LG store

Sources: LG's developer site and LG's own checklist (v5.0), read on 2026-12-23. Not found on LG's public
pages: screenshot size/count, age-rating form, review time, documents asked from sellers. The Seller Lounge form shows these.

## A. Decide first
1. **App name.** Chosen: **Ellie Pro Player**. Still to do: search "Ellie" in the LG store on a TV, and check trademarks. LG refuses names already used in the store.
2. **App id.** `com.ellieplayer.app`. Can never change after publishing.
3. **Support e-mail.** Chosen: amgad.mourad18@gmail.com. Shown publicly in the privacy policy and used for LG's review messages.
4. **Seller type.** Chosen: **individual**, registered in Seller Lounge as **AmgadTech** (the name shown in the store). Use the same name in the privacy policy and UX scenario.

## B. Put online (first version online since 2026-12-23; Ellie for PC and the new privacy policy since the same day)
Hosted with GitHub Pages from the public repository github.com/amgad165/ellie. Local copies: `store/website/`.

| Link | Why |
|---|---|
| https://amgad165.github.io/ellie/test.m3u | Playlist for LG's testers: only open movies and public demo streams |
| https://amgad165.github.io/ellie/ | Download page of Ellie for PC; the My PC page in the app sends people here |
| https://amgad165.github.io/ellie/privacy.html | In case the form asks for a privacy policy link |

After changing `tools/test-playlist.m3u` or `store/privacy-policy.html`, or rebuilding `out/EllieForPC.exe`, copy it to `store/website/` and upload it again.

Never give LG a real IPTV subscription as the test account.

## C. Test on a real LG TV
Install the package (see README), then fill `self_evaluation_checklist_5.0.xlsx`. It must contain **real TV results**;
every row needs Pass or N/A, and a wrong N/A is a rejection reason.

- **N/A for this version:** 4 (ads), 18 (terms), 19 (sign up), 24-25 (payment), 34-35 (Magic-only apps),
  39 (LIVE key, old TVs), 41 (change language), 44 (full/original screen), 52 (DRM)
- **48 (subtitles)** now applies: test it with My PC and a video that has a .srt file next to it
- **Test everything else.** Take most care with:
  - 2 and 6: layout and icons on the home screen (all icons are drawn by the app, no emoji)
  - 15-17: typing with the TV keyboard, including the PIN
  - 20-21: add a playlist, restart the TV, still signed in; then Switch playlist
  - 23: Settings > Adult categories > PIN. Describe this in the Comments field and the UX scenario too
  - 27-30: Magic Remote pointer, OK and wheel
  - 36-38: HOME, BACK and EXIT. BACK on the first screen: exit popup on webOS 6+, Home launcher on webOS 5 and older.
    LG's checklist page also mentions the Home screen for webOS 23-25, so ask in Seller Lounge 1:1 Q&A if a tester objects
  - My PC: the TV finds the PC, code, playback, PC switched off. LG's testers have no PC program running, so they see the three setup steps
  - 43, 45-47, 49-51: movies, live channels, seek, replay, resume

## D. Seller Lounge (seller.lgappstv.com)
**1.6.0 replaced it on 2026-12-28 (submitted by the owner). The history of 1.0.2:** **1.0.2 was submitted on 2026-12-24; see `docs/2-lg-review.md`.** How the draft was filled: saved with images, country, texts, Service Info (Entertainment/Etc, version 1.0.2, 12+, no adult content,
no data collected, privacy link, support e-mail), Feature Info (no special hardware, both remotes) and Test Info (UX document, tester note,
no billing, no ads, no Geo IP block).
The draft has 1.0.2 since 2026-12-23: package, app version, UX document, and a tester note that points to Try the demo (replaced with the Modify button in File Upload, which lets you set the version yourself).
Notes from the submission:
- webOS Cloud Test Lab: terms accepted 2026-12-23 with the owner's OK. Reserve a slot in Chrome (the time zone step asks a question
  Claude's browser pane cannot answer). Lab TVs: webOS 23, 24, 25, 26 only (UK, U.S.A, Korea sets), so webOS 4 to 22 stays untested there
- Self-check list: LG clears it when the version changes. Every item Pass or N/A, real results only. The form saves only when all 53 items are answered; its All Pass button is wrong for the 11 N/A items (see tv-test-results.md)

1. Sign in with an LG account and register as a seller (you accept the terms yourself).
2. Create the app and upload the packages from `npm run package`: `uhd_1920x1080` (4K TVs) and `fhd_1280x720` (Full HD TVs). (1.0.2 was one 4K file.)
3. Upload `store/icon-400.png` (400x400, square, solid background; the tile color must be the same: `#fff0f4` since 1.6.0) and screenshots 1, 2, 3, 4, 8 and 5 from `store/screenshots/` (LG takes 6 at most).
4. Paste the texts from `store/listing.md`.
5. Geo-block: LG's checklist says "Yes" gets a multi-region app rejected.
6. Data safety: no data collected, no third-party SDKs (true for this version; update it when payments are added).
7. Attach the filled checklist and the UX scenario `store/ElliePlayer_UX_Scenario_1.6.0.ppt` (made by `tools/make-ux-doc.ps1` from LG's template; it sets the service area to Egypt).
8. Submit. If LG rejects it, the reasons are listed; fix, raise the version number, resubmit.
