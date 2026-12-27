// Checks Ellie for PC (out/EllieForPC.exe).   npm run build-pc && node tools/test-pc.js
'use strict';
const fs = require('fs'), net = require('net'), path = require('path');
const fixture = require('./pc-fixture');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let failed = 0;
const check = (name, ok, extra) => { if (!ok) failed++; console.log((ok ? 'ok    ' : 'FAIL  ') + name + (ok || extra === undefined ? '' : '  -> ' + JSON.stringify(extra))); };

(async () => {
  const pc = await fixture.start(47911), base = `http://127.0.0.1:${pc.port}/ellie/`;
  const get = (p, o) => fetch(base + p, o), json = async (p) => (await get(p)).json();
  const raw = (text) => new Promise((r) => { let d = ''; const s = net.connect(pc.port, '127.0.0.1', () => s.write(text)); s.on('data', (x) => { d += x; }); s.on('close', () => r(d)); s.on('error', () => r(d)); setTimeout(() => s.destroy(), 1500); });
  try {
    const info = await json('info');
    check('info identifies the program', info.app === 'ellie-for-pc' && info.id.length === 16 && !!info.name, info);
    check('library needs pairing', (await get('library')).status === 401 && (await get('library?t=abc')).status === 401);
    const good = pc.code, bad = good === '000000' ? '000001' : '000000';
    check('wrong code is refused', (await get('pair?code=' + bad)).status === 403);
    const token = (await json(`pair?code=${good}&name=LG%20TV%3Cb%3E`)).token;
    check('right code pairs', /^[0-9a-f]{48}$/.test(token)); await sleep(200);
    check('code can be used once', pc.code !== good && (await get('pair?code=' + good)).status === 403);
    const saved = fs.readFileSync(path.join(pc.config, 'config.json'), 'utf8');
    check('token is stored as a hash, name is cleaned', !saved.includes(token) && saved.includes('"LG TVb"'), saved);

    const T = 't=' + token; let lib;
    for (let i = 0; i < 20; i++) { lib = await json('library?' + T); if (!lib.scanning && lib.videos.length) break; await sleep(250); }
    const names = lib.videos.map((v) => v.name);
    check('videos are found with clean names in natural order', JSON.stringify(names) === JSON.stringify(['Holiday clip', 'Old recording', 'The Movie (2019)', 'Other S01E01', 'Show S01E01', 'Show S01E02', 'Show S01E10']), names);
    check('folders with the same name are told apart', JSON.stringify(lib.folders.map((f) => f.name)) === JSON.stringify(['Videos', 'Other / Season 1', 'Show / Season 1']), lib.folders);
    check('no paths are sent to the TV', !JSON.stringify(lib).includes('ellie-pc-'));
    const movie = lib.videos.find((v) => /Movie/.test(v.name)), url = `video/${movie.id}.mp4?${T}`, size = movie.size;
    const file = fs.readFileSync(path.join(pc.videos, 'The.Movie.2019.1080p.BluRay.x264.mp4'));

    const [whole, part, tail, open, beyond, head] = await Promise.all([get(url), get(url, { headers: { Range: 'bytes=1000-1999' } }), get(url, { headers: { Range: 'bytes=-500' } }),
      get(url, { headers: { Range: `bytes=${size - 100}-` } }), get(url, { headers: { Range: `bytes=${size}-` } }), get(url, { method: 'HEAD' })]);
    const buf = async (r) => Buffer.from(await r.arrayBuffer());
    check('whole file is identical', whole.status === 200 && whole.headers.get('content-type') === 'video/mp4' && (await buf(whole)).equals(file));
    check('byte range is right', part.status === 206 && part.headers.get('content-range') === `bytes 1000-1999/${size}` && (await buf(part)).equals(file.subarray(1000, 2000)));
    check('last bytes and open range are right', (await buf(tail)).equals(file.subarray(size - 500)) && (await buf(open)).equals(file.subarray(size - 100)));
    check('range past the end is refused, HEAD has the size', beyond.status === 416 && Number(head.headers.get('content-length')) === size);
    check('any web page origin works (TV apps have none)', whole.headers.get('access-control-allow-origin') === '*');
    check('video needs the token', (await get(`video/${movie.id}.mp4`)).status === 401);

    const subs = {}; for (const s of movie.subs) subs[s.label] = await (await get(`sub/${s.id}.vtt?${T}`)).text();
    check('SRT becomes WebVTT', /^WEBVTT\n\n1\n00:00:01\.000 --> 00:00:50\.000\n<i>Hello/.test(subs.English), subs);
    check('old Arabic subtitles are readable', /مرحبا/.test(subs.Arabic || ''), subs);
    const thumb = await get(`thumb/${movie.id}.jpg?${T}`), jpg = await buf(thumb);
    check('thumbnail is a picture', thumb.status === 200 && jpg[0] === 0xff && jpg[1] === 0xd8, [thumb.status, jpg.length]);
    if (process.env.LOOK) fs.writeFileSync(path.join(process.env.LOOK, 'thumb.jpg'), jpg);
    check('broken video has no thumbnail', (await get(`thumb/${lib.videos[1].id}.jpg?${T}`)).status === 404);

    const bads = await Promise.all(['video/..%2f..%2fsecret.txt', 'video/secret', '../../secret.txt', 'video/C:/Windows/win.ini', ''].map((p) => raw(`GET /ellie/${p}?${T} HTTP/1.1\r\nConnection: close\r\n\r\n`)));
    check('paths cannot be requested', bads.every((b) => /^HTTP\/1\.1 404/.test(b)), bads.map((b) => b.slice(0, 20)));
    await Promise.all([raw('garbage\r\n\r\n'), raw('GET ' + 'x'.repeat(20000)), raw('GET / HTTP/1.1\r\nRange'), raw('POST /ellie/info HTTP/1.1\r\nContent-Length: 5\r\n\r\nhello')]);
    check('bad requests do not stop it', (await get('info')).status === 200);

    // pictures for the timeline, and what is inside the files
    const t0 = Date.now(), shots = await Promise.all([5, 24, 9999].map((at) => get(`frame/${movie.id}.jpg?${T}&at=${at}`))), pics = await Promise.all(shots.map(buf));
    check('timeline pictures come from different places', shots.every((s) => s.status === 200) && pics.every((p) => p[0] === 0xff && p[1] === 0xd8) && !pics[0].equals(pics[1]), [Date.now() - t0, shots.map((s) => s.status)]);
    check('pictures need the token, broken videos have none', (await get(`frame/${movie.id}.jpg?at=5`)).status === 401 && (await get(`frame/${lib.videos[1].id}.jpg?${T}&at=5`)).status === 404 && (await get(`frame/${movie.id}.jpg?${T}&at=x`)).status === 404);
    const inside = (await json(`details/${movie.id}.json?${T}`)).tracks;
    check('formats of an MP4 are read', inside.length === 2 && inside.some((t) => t.type === 'video' && t.format === 'H.264') && inside.some((t) => t.type === 'audio' && t.format === 'AAC'), inside);
    check('a damaged file has no formats and does no harm', (await json(`details/${lib.videos[1].id}.json?${T}`)).tracks.length === 0);
    fs.writeFileSync(path.join(pc.videos, 'Big film.mkv'), fixture.mkv([[1, 'V_MPEGH/ISO/HEVC', 'und'], [2, 'A_DTS', 'eng'], [2, 'A_TRUEHD', 'ara'], [17, 'S_TEXT/UTF8', 'ara']]));
    fs.writeFileSync(path.join(pc.videos, 'New one.en.ass'), '\ufeff[Script Info]\r\nTitle: x\r\n[Events]\r\nFormat: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text\r\nDialogue: 0,0:00:05.50,0:00:07.00,D,,0,0,0,,{\\i1}Second{\\i0}, with comma\\Nand line\r\nDialogue: 0,0:00:01.00,0:00:02.00,D,,0,0,0,,First\r\nDialogue: 0,0:00:01.00,0:00:02.00,D,,0,0,0,,{\\p1}m 0 0 l 1 1\r\n');
    fs.writeFileSync(path.join(pc.videos, 'New one.fr.sub'), '{1}{1}25.000\r\n{25}{50}{y:i}Bonjour|le monde\r\n');
    fs.copyFileSync(path.join(pc.videos, 'Holiday clip.mp4'), path.join(pc.videos, 'New one.mp4'));
    let seen = false; for (let i = 0; i < 30 && !seen; i++) { await sleep(300); seen = (await json('library?' + T)).videos.some((v) => v.name === 'New one'); }
    check('a new video appears by itself', seen);
    const later = (await json('library?' + T)).videos, extra = {}; for (const s of later.find((v) => v.name === 'New one').subs) extra[s.label] = await (await get(`sub/${s.id}.vtt?${T}`)).text();
    check('ASS subtitles are read, in order and without codes', extra.English === 'WEBVTT\n\n00:00:01.000 --> 00:00:02.000\nFirst\n\n00:00:05.500 --> 00:00:07.000\nSecond, with comma\nand line\n\n', extra);
    check('SUB subtitles are read', extra.French === 'WEBVTT\n\n00:00:01.000 --> 00:00:02.000\nBonjour\nle monde\n\n', extra);
    const big = (await json(`details/${later.find((v) => v.name === 'Big film').id}.json?${T}`)).tracks;
    check('formats and languages of an MKV are read', JSON.stringify(big.map((t) => [t.type, t.format, t.lang])) === JSON.stringify([['video', 'HEVC', 'und'], ['audio', 'DTS', 'eng'], ['audio', 'Dolby TrueHD', 'ara'], ['text', 'S_TEXT/UTF8', 'ara']]), big);
    fs.unlinkSync(path.join(pc.videos, 'New one.mp4'));

    await pc.kill(); await pc.run();
    check('TV stays connected after a restart', (await get('library?' + T)).status === 200 && (await json('info')).id === info.id);
    const statuses = []; for (let i = 0; i < 6; i++) statuses.push((await get('pair?code=abc')).status);
    check('guessing the code is blocked', statuses[5] === 429 && (await get('pair?code=' + pc.code)).status === 429, statuses);
  } finally { await pc.stop(); }
  console.log(failed ? failed + ' check(s) failed' : 'all checks passed');
  process.exit(failed ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
