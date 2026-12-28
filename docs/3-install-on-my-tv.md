# Install Ellie Pro Player on your own LG TV, without the store

Free, allowed by LG, and it does not touch the review. The PC sends the app file (`.ipk`, about 100 KB) to the TV over the home network,
like copying from a USB stick. After that the app runs on the TV by itself.

Needs: an LG TV with webOS 4 or newer (about 2018 and later), the TV online, and the PC on the **same network**.

## On the TV
1. In the LG store on the TV, install **Developer Mode**.
2. Open it and sign in with an [LG developer](https://webostv.developer.lge.com) account.
3. Turn on **Dev Mode Status**. The TV restarts.
4. Open Developer Mode again and turn on **Key Server**. Leave the app open: it shows the passphrase (6 characters, capital and small
   letters matter). The TV's IP address is there too, or in the TV's network settings.

## On the PC, in the project folder
Once per TV (replace the IP address):
```powershell
npx ares-setup-device --add tv -i "host=192.168.1.50" -i "port=9922" -i "username=prisoner"
npx ares-novacom --device tv --getkey
```
The second command asks for the passphrase. If the first one gives an error, run `npx ares-setup-device`, choose **add**, and enter the name
`tv`, the IP address, port `9922` and user `prisoner`. No password is needed.

Check the connection. It prints the TV model and version:
```powershell
npx ares-device --system-info --device tv
```

Install and open. Use `install-tv` for a 4K TV, or `install-tv-fhd` for a Full HD TV:
```powershell
npm run package
npm run install-tv
npm run launch-tv
```

Look for errors while it runs: `npm run inspect-tv`. Remove the app: `npx ares-install --device tv --remove com.ellieplayer.app`.

## How long it stays
The Developer Mode app shows the time left (Remain Session). Press **EXTEND** before it ends; it cannot be extended afterwards.
The installed app is removed when the TV restarts after the time has run out, or after ten restarts without internet. Then repeat the steps.

## What to test
Write the results in `store/tv-test-results.md`: date, TV model, webOS version, app version.

- [ ] The app opens, and texts and pictures look right
- [ ] **Try the demo** opens Home
- [ ] A movie plays with picture and sound, **fills the whole screen**, and the buttons show on top of it (the video layer is new since 1.0.2)
- [ ] Pause, forward, back, Resume, and play again to the end
- [ ] In a movie: Up opens "Go to"; number 5 jumps to the middle; pull out the network cable for 20 seconds: it continues by itself
- [ ] Scrolling through all movies and moving between screens is smooth; the second start opens Home quickly
- [ ] Search with the English and Arabic keyboard; Continue watching opens at the right time
- [ ] Settings > العربية: the whole app is in Arabic, starts on the right, letters are not cut off, and the remote moves the right way
- [ ] A live channel plays; changing channel quickly with Up/Down works (it may wait some seconds and say why)
- [ ] BACK leaves the video, and no picture stays behind the menus
- [ ] Remote: arrows, OK, BACK, HOME, yellow key, number keys; Magic Remote pointer and wheel
- [ ] TV keyboard: add a playlist, search, PIN
- [ ] Your own IPTV login (you type it; it never goes into Git)
- [ ] Turn the TV off and on: the playlist is still there
- [ ] My PC (`4-my-pc-streaming.md`), with a subtitle file
- [ ] Online subtitles (after the key, `5-online-subtitles.md`): search, choose, move the timing; open the movie again: the subtitle is still there
- [ ] Options > Picture with a wide film: Original (black bars, nobody looks too tall), Zoom, Stretch
- [ ] Options > Subtitle style, Sleep timer (15 minutes), Repeat, Video details
- [ ] A video with two languages: change Audio; the next episode starts in the same language
- [ ] A PC video: preview pictures while moving along the timeline (copy the new `out/EllieForPC.exe` to the PC first)
- [ ] Live TV: 0 goes back to the last channel; Right opens Options; Past programs if the provider has them
- [ ] BACK on the first page: exit question (webOS 6 and newer) or the Home screen (older)
