# Online subtitles (OpenSubtitles.com)

In a movie, an episode or a PC video: **Subtitles > Search online**, choose one, and if it comes too early or too late **Subtitles > Adjust timing** (left / right, half a second each).
**Language** at the top of the list: Arabic and English together, or one of 25 languages; the TV remembers it. When the service does not answer, the app tries once more by itself, then says what is wrong next to the subtitle.
The TV keeps the subtitle and its timing, so nothing is downloaded a second time.

## The key (done on 2026-12-27, only needed again for a new key)
Without the key the app hides everything about online subtitles.
1. Create a free account at https://www.opensubtitles.com and confirm the e-mail.
2. Open https://www.opensubtitles.com/en/consumers and create a consumer named `Ellie Player`.
3. Copy its **API key** into `src/js/config.js`: `subtitles: { key: 'HERE', ...`.
4. Run `npm run dev`, play a movie and search. Then `npm run package`.

The key is inside the app file, so anyone who opens the file can read it. That is normal for this service. Never put an OpenSubtitles username or password in the project.

## Limits of the free key
- 5 downloads a day for each home without signing in. Searching has no daily limit.
- Then the viewer signs in on the TV with an own free account (20 a day). Also in Settings > Online subtitles.
- A paid plan ($20 a month for 2,000 downloads a day, seen 2026-12-27) lets everybody download without signing in.

## Their rules (terms of 13 October 2026)
- "Subtitles provided by OpenSubtitles.com" must stay visible in the list, and must be in the store description.
- No downloading in advance, no copies on our own server, no way around the limits.
- Tell them when the app is published, so they add it to their list of programs.
