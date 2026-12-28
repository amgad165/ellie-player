# Start here: continue Ellie Pro Player on the home PC

For the owner and for the Claude agent on the home PC. Written on 2026-12-24.

## Set up (once)
1. Install [Git](https://git-scm.com/download/win), [Node.js](https://nodejs.org) 22 or newer (LTS) and Google Chrome.
2. Run these one by one:
   ```powershell
   git clone https://github.com/amgad165/ellie-player
   cd ellie-player
   npm install
   npm run dev
   ```
   The repository is private: sign in to GitHub as `amgad165` when asked.
3. Open http://localhost:5180. Arrow keys, Enter and Esc work like the remote (Esc = BACK).

Already cloned? Run `git pull`, then `npm install`.

## Which file has what
| File | Content |
|---|---|
| `CLAUDE.md` | Current state, decisions, open work. Read it first |
| `docs/2-lg-review.md` | What was submitted to LG, when the reply comes, what to do then |
| `docs/3-install-on-my-tv.md` | Put the app on your own LG TV now, without the store |
| `docs/4-my-pc-streaming.md` | Watch videos from a Windows folder on the TV |
| `README.md` | The code and the commands |
| `store/` | Texts, pictures and documents for the LG store |

## Next steps, in this order
1. Install 1.6.0 on a real LG TV (`docs/3-install-on-my-tv.md`) and do the test list there. Video playback and My PC were **never seen on
   a real TV** by Claude, so this is the most useful thing to do while LG reviews.
2. Fix what the test finds and write the results in `store/tv-test-results.md`.
3. When LG replies, follow `docs/2-lg-review.md`.

## Not in Git
- `out/` (the TV packages and EllieForPC.exe): make them with `npm run package` and `npm run build-pc`; the latest finished files are in `release/`
- Passwords and the owner's real IPTV login. Never commit them and never give them to LG

## For the agent
- The owner wants simple words, short steps, and to discuss a new feature before it is built.
- The owner types every password, passphrase and sign-in.
- Do not change the demo list (`amgad165/ellie`, `test.m3u`) while LG is reviewing, and keep the website online.
- Do not write Pass in a test list for something nobody has seen working.
- At the end of a work session, commit and push if the owner agrees, so both PCs stay the same. Pull before starting.
