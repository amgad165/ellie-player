// Starts out/EllieForPC.exe for tests: temporary settings, sample folder, this PC only (no firewall question).
'use strict';
const { spawn } = require('child_process');
const fs = require('fs'), os = require('os'), path = require('path');
const SAMPLE = 'https://media.w3.org/2010/05/sintel/trailer.mp4';   // 52 seconds, open movie trailer

async function sampleVideo() {
  const file = path.join(os.tmpdir(), 'ellie-sample.mp4');
  if (!fs.existsSync(file)) fs.writeFileSync(file, Buffer.from(await (await fetch(SAMPLE)).arrayBuffer()));
  return file;
}

/** The first bytes of an MKV file: enough to see its tracks. */
exports.mkv = (tracks) => {
  const el = (id, body) => { const b = Buffer.isBuffer(body) ? body : Buffer.from(body), size = Buffer.from([0x10 | b.length >> 24, b.length >> 16 & 255, b.length >> 8 & 255, b.length & 255]); return Buffer.concat([Buffer.from(id, 'hex'), size, b]); };
  const list = el('1654ae6b', Buffer.concat(tracks.map(([type, codec, lang]) => el('ae', Buffer.concat([el('83', [type]), el('86', codec), el('22b59c', lang)])))));
  return Buffer.concat([el('1a45dfa3', el('4282', 'matroska')), Buffer.from('18538067', 'hex'), Buffer.from([0x01, 255, 255, 255, 255, 255, 255, 255]), el('ec', Buffer.alloc(300)), list]);
};

exports.start = async (port) => {
  const root = fs.mkdtempSync(path.join(fs.realpathSync.native(os.tmpdir()), 'ellie-pc-')), videos = path.join(root, 'Videos'), config = path.join(root, 'config');
  const sample = await sampleVideo(), put = (...p) => { const f = path.join(videos, ...p); fs.mkdirSync(path.dirname(f), { recursive: true }); fs.copyFileSync(sample, f); };
  put('The.Movie.2019.1080p.BluRay.x264.mp4');
  put('Holiday clip.mp4');
  for (const n of [1, 2, 10]) put('Show', 'Season 1', `Show.S01E${String(n).padStart(2, '0')}.720p.mp4`);
  put('Other', 'Season 1', 'Other S01E01.mp4');
  fs.writeFileSync(path.join(videos, 'Old recording.mkv'), 'this is not a video');
  fs.writeFileSync(path.join(videos, 'secret.txt'), 'not shared');
  fs.writeFileSync(path.join(videos, 'program.ts'), 'const a = 1;');
  fs.writeFileSync(path.join(videos, 'The.Movie.2019.1080p.BluRay.x264.en.srt'), '1\r\n00:00:01,000 --> 00:00:50,000\r\n<i>Hello</i> from the PC\r\n');
  // "مرحبا" in the old Windows Arabic encoding, as many Arabic subtitle files are
  fs.writeFileSync(path.join(videos, 'The.Movie.2019.1080p.BluRay.x264.ar.srt'), Buffer.concat([Buffer.from('1\r\n00:00:01,000 --> 00:00:50,000\r\n'), Buffer.from([0xe3, 0xd1, 0xcd, 0xc8, 0xc7]), Buffer.from('\r\n')]));
  fs.mkdirSync(config);
  fs.writeFileSync(path.join(config, 'config.json'), JSON.stringify({ folders: [videos] }));
  const state = { root, videos, config, port, code: null, child: null };
  state.run = () => new Promise((resolve, reject) => {
    state.child = spawn(path.join(__dirname, '..', 'out', 'EllieForPC.exe'), ['--headless', '--name', 'FAMILY-PC', '--local', '--port', String(port), '--config', config]);
    state.child.stdout.on('data', (d) => {
      for (const line of String(d).split(/\r?\n/)) {
        const m = /^(ready|code|error) (.*)$/.exec(line);
        if (!m) continue;
        if (m[1] === 'error') return reject(new Error(line));
        if (m[1] === 'ready') { state.port = Number(m[2].split(' ')[0]); state.code = m[2].split(' ')[1]; resolve(); } else state.code = m[2];
      }
    });
    setTimeout(() => reject(new Error('Ellie for PC did not start')), 15000);
  });
  state.kill = () => new Promise((r) => { state.child.once('exit', r); state.child.kill(); });
  state.stop = async () => { await state.kill(); try { fs.rmSync(root, { recursive: true, force: true }); } catch (e) { /* still locked */ } };
  await state.run();
  return state;
};
