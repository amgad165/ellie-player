# UX scenario text (copy into LG's template)

**Version:** 1.0.2 (the document for newer versions is written by `tools/make-ux-doc.ps1`, which is more recent than this text). **Developer / e-mail:** AmgadTech / amgad.mourad18@gmail.com

## Login information for QA
No account is needed. On first start choose **Try the demo**. It opens this test playlist, which can also be typed under **M3U link**:
https://amgad165.github.io/ellie/test.m3u
It contains 2 test channels and 4 open movies. There is no device limit.
**Series is empty with this playlist.** Episodes and the TV guide need an Xtream Codes server.

## Start page: Add your playlist (screenshot 7)
1. Xtream Codes / M3U link: choose the playlist type. **My PC** needs no playlist and opens the My PC page
2. Text fields: OK opens the keyboard
3. Save and connect: checks the playlist and opens Home
4. Try the demo: opens a playlist with free test videos
5. Cancel: previous page
6. Privacy policy

## Main page: Home (screenshot 1)
1. Top menu, the same on every main page: Home, Live TV, Movies, Series, My PC, Search (magnifier icon), Settings (sliders icon). UP moves to the menu.
2. Last watched title: Resume, Details
3. Continue watching: titles not finished yet
4. Favorite channels: OK plays the channel
On first use, 2 to 4 are replaced by "Watch live TV" and "Browse movies".
BACK: exit popup (webOS 6 and newer) or Home launcher (webOS 5 and older)

## Sub pages
- **Live TV:** categories on the left, channels in the middle, TV guide of the selected channel on the right. OK plays, the yellow key adds a favorite. BACK goes from channels to categories, then Home.
- **Movies / Series (2):** categories on the left, titles on the right.
- **My PC (8), optional:** plays the user's own videos from a Windows PC in the same home network, using the free program Ellie for PC (https://amgad165.github.io/ellie/). The TV searches for the PC, the user selects it and enters the 6-digit code shown on the PC. Then: folders on the left, videos on the right, OK plays. Without the program the page shows the three setup steps.
- **Details (3):** Play, or Resume / Play from start, and Favorite. Series also show seasons and episodes.
- **Player, movie or episode (4):** OK pause/play, left/right 10 seconds (hold to go faster), DOWN moves to the buttons: from start, previous/next episode, 10 seconds back/forward, episode list, and audio and subtitles when the video has them. BACK exits.
- **Player, live TV:** OK opens the channel list, up/down or CH+/- changes channel, left/right shows channel info, number keys jump to a channel, yellow key adds a favorite. BACK exits.
- **Connection problems:** the player reconnects by itself and a movie continues from the same place. If that fails, a message offers Try again, Choose another channel (live TV) and Back.
- **Search (5):** OK opens the keyboard; results are grouped by type.
- **Settings (6):** switch or reload playlist, live format, adult categories, privacy policy.

## Adult verification
The app has no content of its own; the optional demo opens free test videos from the internet. Categories in the user's playlist that are named as adult are hidden.
To show them: Settings > Adult categories > Shown, then a 4-digit PIN. The PIN is created on first use and asked again after every app restart.

## Paid content / in-app ads
None.
