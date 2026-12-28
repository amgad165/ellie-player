# Ellie Pro Player: short summary (2026-12-24)

I am the owner. Please use simple words and short steps. You cannot see my code or my TV, so ask me when you need something.

**What it is:** a media player app for LG TVs (webOS 4 and newer). Users add their own IPTV playlist (Xtream login or M3U link), or watch
videos from their Windows PC. It includes no channels. Egypt first; free now, a cheap subscription later.

**State**
- Version 1.0.2 was sent to LG for review on 2026-12-24, for 4K TVs in Egypt. LG says 2 to 3 weeks on average (about January 7 to 14, 2027).
- Version 1.6.0 is ready but not sent. It adds Full HD TVs, better search, Home rows, watch history, "Go to" inside a video, longer reconnecting, an Arabic interface, a new logo, online subtitles, and player options (picture shape, subtitle style, sleep timer, audio language, past programs, last channel, preview pictures for PC videos), color themes (with an automatic Christmas theme) and three layouts (Cinema, Classic, Simple).
- Tests pass on the PC. Video and My PC were not yet confirmed on a real TV.
- Code: private GitHub repository `amgad165/ellie-player`, details in `CLAUDE.md` and `docs/`. Website and demo list: public repository
  `amgad165/ellie`; do not change it during the review.

**Install on my own LG TV now (no store needed)**
1. TV: install **Developer Mode** from the LG store, sign in with my LG developer account, turn on **Dev Mode Status** (the TV restarts),
   open it again and turn on **Key Server**.
2. PC on the same network, with Git and Node.js 22 or newer. Use the TV's IP address:
   ```powershell
   git clone https://github.com/amgad165/ellie-player
   cd ellie-player
   npm install
   npx ares-setup-device --add tv -i "host=TV_IP_ADDRESS" -i "port=9922" -i "username=prisoner"
   npx ares-novacom --device tv --getkey
   npm run package
   npm run install-tv
   npm run launch-tv
   ```
   `--getkey` asks for the passphrase shown on the TV. For a Full HD TV use `npm run install-tv-fhd` instead of `install-tv`.
3. Press **EXTEND** in Developer Mode before its time runs out, or the app is removed.

**Test on the TV:** Try the demo, a movie (picture, sound, full screen, pause, forward), a live channel, BACK, the TV keyboard, My PC.

**My PC (videos from a Windows folder)**
1. PC: download Ellie for PC from https://amgad165.github.io/ellie/, open it, allow **Private networks**, click **Add folder**.
2. TV: Ellie Pro Player > **My PC** > choose the computer > enter the 6-digit code. Both must be on the same network and the PC must stay on.

**Next:** test 1.6.0 on my TV, fix problems, wait for LG. If LG rejects 1.0.2, fix every reason before sending again: five rejections in a
row, or the same problems a third time, block the app for three months.
