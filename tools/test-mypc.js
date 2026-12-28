// Checks "My PC" in the TV app together with the real Ellie for PC program.   npm run build-pc && node tools/test-mypc.js
'use strict';
process.env.PLAIN = '1';   // it remakes a store picture: normal colors
const fixture = require('./pc-fixture');
const PC_PORT = 47921;
let pc;
require('./harness').run(5182, 9334, async ({ sleep, check: report, ev, key, leave, type, until, shot, look, menu, count, active, screenName, focus, playing, UP, RIGHT, LEFT, DOWN, OK, BACK }) => {
  pc = await fixture.start(PC_PORT);
  const check = (name, ok, extra) => { report(name, ok, extra); if (!ok) throw new Error('stopped at the first failure'); };   // later steps depend on earlier ones
  try {
  const dialog = `document.getElementById('dialog').textContent`, text = (sel) => ev(`(document.querySelector('${sel}')||{}).textContent||''`);
  const sub = `document.getElementById('player-subs').textContent`, time = `document.getElementById('video').currentTime`;
  await ev(`IPTV.PC.extraHosts=['127.0.0.1:1','127.0.0.1:${PC_PORT}']`);
  check('network addresses are listed nearest first', await ev(`IPTV.PC._neighbours('192.168.1.20','255.255.255.0').length===253&&IPTV.PC._neighbours('192.168.1.20','255.255.255.0').slice(0,2).join()==='192.168.1.19,192.168.1.21'&&IPTV.PC._neighbours('10.0.5.9','255.255.0.0').length<=1022`));

  // start without a playlist
  await key(UP); await key(RIGHT, 2); await key(OK); await look('pc-start'); await key(DOWN); check('PC only needs no fields', /Continue/.test(await ev(focus)), await ev(focus)); await key(OK);
  check('My PC opens', await until(`${screenName}==='pc'`));
  check('PC is found by itself', await until(`document.querySelectorAll('${active}.found .row').length===1`), await text('.found')); await look('pc-setup');
  check('menu has no empty playlist sections', !/Live TV|Movies/.test(await text(active + '.nav')));

  // code
  await key(OK); check('code is asked', /Enter the code/.test(await ev(dialog))); await key(OK); await type(pc.code === '111111' ? '222222' : '111111'); await key(OK); await key(OK);
  check('wrong code is explained', await until(`/not right/.test(${dialog})`), await ev(dialog)); await key(OK);
  await key(OK); await type(pc.code); await look('pc-code'); await key(OK); await key(OK);
  check('videos are listed', await until(`document.querySelectorAll('${active}.card').length===7`));
  await until(`document.querySelectorAll('${active}.poster.has-img').length>=6`, 15000); check('thumbnails are shown', await count('.poster.has-img') >= 6, await count('.poster.has-img'));
  await key(RIGHT); await key(RIGHT, 2); await sleep(2500); await shot('8-my-pc');

  // play with subtitles
  check('movie is focused', /The Movie \(2019\)/.test(await ev(focus)), await ev(focus)); await key(OK);
  check('PC video plays', await until(playing)); check('subtitle is shown', await until(`${sub}.length>0`), await ev(sub)); await look('pc-player');
  await key(DOWN); await key(RIGHT, 9); await key(LEFT); check('subtitle button is there', /Subtitles/.test(await text('.osd .btn.focused')), await text('.osd .controls')); await key(OK);
  check('subtitle files are listed', /Off.*Arabic.*English/.test(await text('#player-panel'))); await look('pc-subs');
  await key(DOWN); const chosen = await text('#player-panel .row.focused'); await key(OK);
  check('choosing a subtitle works', await until(/English/.test(chosen) ? `/^Hello from the PC$/.test(${sub})` : `/مرحبا/.test(${sub})`), [chosen, await ev(sub)]);
  await key(UP); await ev(`document.getElementById('video').currentTime=35`); await sleep(1500);

  // PC disappears and comes back
  await pc.kill(); await ev(`document.getElementById('video').currentTime=5`); await sleep(300); await ev(`document.getElementById('video').currentTime=44`);
  const gone = await until(`/cannot be reached/.test(document.getElementById('player-card').textContent)`, 4000);
  await ev(`document.getElementById('video').dispatchEvent(new Event('error'))`);   // small files are fully buffered, so force the break
  check('player reports or repairs a lost PC', gone || await until(`/onnect/.test(document.getElementById('player-status').textContent)`, 5000)); await look('pc-lost');
  await pc.run(); check('video continues when the PC is back', await until(`${playing}&&${time}>40`, 40000), await ev(time));
  await leave(); check('progress is shown on the card', await count('.card .bar') === 1);
  await key(OK); check('resume is offered', /Resume/.test(await ev(dialog)), await ev(dialog)); await key(OK); check('resume continues', await until(`${playing}&&${time}>38`)); await leave();

  // broken file, series
  await key(LEFT); await key(OK); check('unsupported file is explained', await until(`/may not support the format/.test(document.getElementById('player-card').textContent)`, 30000)); await key(BACK);
  await key(BACK); await key(DOWN, 2); await key(OK); check('folder shows its videos', await count('.card') === 1 && /Other/.test(await ev(focus)), await ev(focus));
  await key(BACK); await key(DOWN); await key(OK); await key(OK); await until(playing); await ev(`document.getElementById('video').currentTime=51.5`);
  check('next episode is offered', await until(`/Next episode.*S01E02/.test(document.getElementById('player-card').textContent)`, 15000), await text('#player-card')); await key(OK);
  check('next episode plays', await until(`${playing}&&/S01E02/.test(document.getElementById('osd').textContent)`)); await leave();

  // home, search
  await key(BACK, 2); check('Home resumes the PC video', await until(`/The Movie.*Resume/.test((document.querySelector('.screen.active .hero')||{}).textContent)`), await text(active + '.hero')); await sleep(800); await look('pc-home');
  await key(OK); check('Resume on Home plays it', await until(`${playing}&&${time}>38`)); await leave();
  await key(UP); await key(RIGHT, 2); await key(OK); await key(UP); await key(OK); await type('show'); await key(OK);
  check('search finds PC videos', await until(`document.querySelectorAll('${active}.card.wide').length===3`), await count('.card')); await look('pc-search'); await key(BACK);

  // the PC gets another address
  await ev(`(function(){var l=IPTV.Store.pc();l.address='127.0.0.1:1';IPTV.Store.setPc(l)})()`); await ev(`location.reload()`); await sleep(1500);
  await until(`!!(window.IPTV&&IPTV.App&&document.querySelector('.screen.active'))`); await ev(`IPTV.PC.extraHosts=['127.0.0.1:${PC_PORT}']`);
  await until(`!!IPTV.App.profile`); await ev(`IPTV.App.go('pc')`);
  check('PC is found again at a new address', await until(`document.querySelectorAll('${active}.card').length===7`, 20000));
  await key(BACK); await menu(3); check('settings show the PC', /Connected to/.test(await text(active + '.setting-list'))); await look('pc-settings');

  // PC switched off
  await pc.kill(); await ev(`IPTV.PC._forget()`); await ev(`IPTV.App.go('pc')`);
  check('switched-off PC is explained', await until(`/cannot be reached/.test((document.querySelector('.pc-off')||{}).textContent)`, 20000)); await look('pc-off');
  await pc.run(); await key(OK); check('Try again works', await until(`document.querySelectorAll('${active}.card').length===7`));
  const fs = require('fs'), path = require('path'), file = path.join(pc.config, 'config.json');
  await pc.kill(); const c = JSON.parse(fs.readFileSync(file, 'utf8')); c.tvs = []; fs.writeFileSync(file, JSON.stringify(c)); await pc.run();
  await ev(`IPTV.App.go('home');IPTV.App.go('pc')`); check('TV removed on the PC must connect again', await until(`/disconnected on the PC/.test((document.querySelector('.pc-setup')||{}).textContent)`));
  } finally { await pc.stop(); }
});
