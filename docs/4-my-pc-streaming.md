# My PC: watch videos from a Windows folder on the TV

Part of the app (1.0.2 and newer). It needs the free program **Ellie for PC** on a Windows 10 or 11 PC.

## On the PC (once)
1. Download it from https://amgad165.github.io/ellie/ or build it with `npm run build-pc` (`out/EllieForPC.exe`).
2. Open `EllieForPC.exe`. It is not digitally signed yet, so Windows may show a blue warning: **More info**, then **Run anyway**.
3. If Windows asks about network access, allow **Private networks**. Otherwise the TV cannot find the PC.
4. **Add folder** and choose the video folder. Tick **Start with Windows** if you want it always ready.
5. The window shows a **6-digit code**. Closing the window leaves the program running next to the clock; to stop it, right-click its icon > Exit.

## On the TV
1. Open Ellie Pro Player and choose **My PC**.
2. Choose the computer and enter the code.
3. PC not in the list? Choose **Enter address** and type the address shown in Ellie for PC.

## Good to know
- PC and TV must be on the same home network. It does not work over the internet.
- The PC must be on, with the program running, while you watch.
- Videos are sent as they are, so the TV must support the format. MP4 is safest, MKV often works, old AVI may not.
- Subtitles: a `.srt`, `.vtt`, `.ass`, `.ssa` or text `.sub` file next to the video with the same name, for example `Movie.mp4` and `Movie.ar.srt`.
- Preview pictures: move along the timeline and the TV shows a picture of that place. This needs Ellie for PC 1.1.0, and works for the formats that Windows itself can play.
- No sound? The TV says so when the file has DTS, Dolby TrueHD or another sound format that many LG TVs cannot play. Options > Video details shows the formats.

## If it does not work
| Problem | Try |
|---|---|
| TV does not find the PC | Is the program open? Same network? Is the Windows network set to Private? Then **Enter address** |
| Still nothing | Allow `EllieForPC.exe` in Windows Defender Firewall for private networks. The program uses TCP port 47810 (up to 47814 if it is taken) |
| Video does not play | Try an MP4 (H.264 video, AAC sound) to see if the format is the problem |

## For the agent
Code: `pc/Server.cs` (library and server), `pc/Program.cs` (window), `src/js/pc.js` and `src/js/pc-screens.js` (TV side).
Tests: `node tools/test-pc.js` and `node tools/test-mypc.js`; they pass on the PC.
Not tested yet: a real TV, and the Windows firewall question. A code-signing certificate costs money; decide when there are users.
