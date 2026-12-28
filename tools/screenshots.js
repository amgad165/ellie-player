// Checks the main flows with the test playlist and saves the store screenshots to store/screenshots.   node tools/screenshots.js
'use strict';
const fs = require('fs'), path = require('path');
process.env.PLAIN = '1';
require('./harness').run(5181, 9333, async ({ SCALE, PORT, dir, started, sleep, check, cdp, ev, key, leave, type, mouse, until, shot, look, menu, click, clickOn, count, active, screenName, focus, playing, UP, LEFT, RIGHT, DOWN, OK, BACK }) => {
  // add the M3U playlist using only the remote keys
  await shot('7-add-playlist');
  // the demo, with the remote only
  await key(DOWN, 4); await key(RIGHT); check('demo button is next to Save', /Try the demo/.test(await ev(focus)), await ev(focus)); await key(OK);
  check('demo opens Home', await until(`${screenName}==='home'`), await ev(`document.getElementById('dialog').textContent`));
  check('demo has channels and movies', await ev(`Promise.all([IPTV.App.source.streams('live'),IPTV.App.source.streams('vod')]).then(function(r){return r[0].length===2&&r[1].length===4})`));
  await ev(`IPTV.App.login({type:'m3u',name:'Demo',url:IPTV.config.demo,id:IPTV.App.profile.id},true)`); await sleep(2500);
  check('demo is saved once', await ev(`IPTV.Store.profiles().length`) === 1);
  await ev(`localStorage.clear()`); await cdp('Page.reload'); await sleep(1000); await until(started);
  check('bundled font is used', await ev(`document.fonts.load('700 30px Figtree').then(function(f){return f.length===1})`));
  await key(UP); await key(RIGHT); await key(OK); await key(DOWN); await key(OK); await type('My playlist');
  await key(OK); check('OK in a text field moves to the next field', await ev(`IPTV.Nav.current.placeholder.indexOf('get.php')>0`));
  await key(OK); await type(`http://localhost:${PORT}/test.m3u`); await key(DOWN);
  check('Save is below the last field', /Save/.test(await ev(focus)), await ev(focus)); await key(OK);
  check('playlist connects', await until(`${screenName}==='home'`), await ev(focus));

  // live TV
  await key(RIGHT); await key(OK); check('live list opens', await until(`document.querySelectorAll('${active}.row').length===2`));
  await key(RIGHT); check('channel panel follows focus', /Live test channel/.test(await ev(`document.querySelector('.guide').textContent`)));
  await key(405); check('yellow key adds a favorite', await count('.star.on') === 1);
  await key(OK); check('live channel plays', await until(playing));
  check('video fills the window without a transform', await ev(`(function(){var v=document.getElementById('video'),r=v.getBoundingClientRect();if(r.left||r.top||r.width!==innerWidth||r.height!==innerHeight)return false;for(var e=v;e;e=e.parentElement)if(getComputedStyle(e).transform!=='none')return false;return getComputedStyle(v).visibility==='visible'})()`));
  check('info bar hides', await until(`document.getElementById('osd').classList.contains('hidden')`, 12000));
  await mouse('mouseMoved', 900, 500); await mouse('mouseMoved', 920, 520);
  check('pointer movement shows info bar', await ev(`!document.getElementById('osd').classList.contains('hidden')`));
  await key(OK); check('OK opens the channel list', await ev(`document.querySelectorAll('#player-panel .row').length===2`)); await look('panel');
  await key(DOWN); await key(OK); check('picking a channel plays it', await until(`${playing}&&/channel 2/.test(document.querySelector('#osd').textContent)`));
  check('the channel name is beside its logo', await ev(`(function(){var a=document.querySelector('.osd .chlogo').getBoundingClientRect(),b=document.querySelector('.osd .title').getBoundingClientRect();return b.left>a.right&&b.left<a.right+${60 * SCALE}&&b.top<a.bottom&&b.bottom>a.top&&b.right<innerWidth})()`));
  await key(UP); await sleep(600); check('UP/DOWN changes channel', await until(playing) && await ev(`/Live test/.test(document.querySelector('#osd').textContent)`)); await look('live');
  await leave(); check('BACK leaves the player', await ev(`!IPTV.Player.isOpen()`));
  await key(BACK, 2); check('BACK returns home', await ev(screenName) === 'home');
  check('video is hidden after playing', await ev(`getComputedStyle(document.getElementById('video')).visibility==='hidden'`));
  check('favorite is on Home', await count('[data-group=row-favs] .ch-tile') === 1);

  // movies, opened from the top menu
  await menu(2); check('menu opens Movies', await until(`document.querySelectorAll('${active}.card').length===4`)); await key(RIGHT);
  await sleep(6000); await shot('2-movies');
  await key(RIGHT); await key(OK); await until(`${screenName}==='details'`); await sleep(2500); await shot('3-details');
  await key(OK); check('movie plays', await until(playing, 60000));
  await key(RIGHT, 12); await sleep(1500); check('seek works', await until(`document.getElementById('video').currentTime>100&&${playing}`, 60000));
  await key(DOWN); await sleep(1500); await click(900, 400); check('pointer click pauses', await ev(`document.getElementById('video').paused`));
  await clickOn('.ctl.main'); check('play button resumes', await ev(`!document.getElementById('video').paused`));
  const before = await ev(`document.getElementById('video').currentTime`);
  await clickOn('[data-act=rewind]'); await sleep(1500); check('rewind button works', await ev(`document.getElementById('video').currentTime`) < before - 4);
  await until(playing, 60000);
  await key(DOWN); await key(RIGHT); await key(OK); await sleep(900); check('buttons work with the arrows', await ev(`document.querySelector('.ctl.focused').getAttribute('data-act')==='forward'`)); await look('buttons'); await shot('4-player');
  await key(UP); await until(playing, 60000);
  // cut the network in the middle of the movie
  const net = (offline) => cdp('Network.emulateNetworkConditions', { offline, latency: 0, downloadThroughput: -1, uploadThroughput: -1 });
  await net(true); await ev(`document.getElementById('video').currentTime=400`);
  check('lost network is announced', await until(`/internet|connection/i.test(document.getElementById('player-status').textContent)`, 40000)); await look('offline');
  await net(false); check('movie continues by itself at the same place', await until(`document.getElementById('video').currentTime>395&&document.getElementById('video').currentTime<440&&${playing}`, 60000), await ev(`[document.getElementById('video').currentTime,document.getElementById('player-status').textContent,document.getElementById('player-card').textContent]`));
  await ev(`document.getElementById('video').currentTime=130`); await sleep(1500); await until(playing, 60000);
  await mouse('mouseMoved', 700, 300); await clickOn('.osd-back'); check('Back button leaves the player', await ev(`!IPTV.Player.isOpen()`));
  check('resume offered', /Resume/.test(await ev(focus)), await ev(focus));
  await key(BACK, 3); await sleep(1500); check('home again', await ev(screenName) === 'home');
  check('Home offers to resume', /Resume, (\d+ h )?\d+ min left/.test(await ev(`document.querySelector('.hero').textContent`))); await key(UP); await key(DOWN); await shot('1-home');
  await key(OK); check('Resume on Home continues the movie', await until(`document.getElementById('video').currentTime>60&&${playing}`, 60000));
  await leave(); check('back on Home after playing', await ev(screenName) === 'home' && await ev(`!IPTV.Player.isOpen()`));

  // search
  await menu(5); check('menu opens Search', await ev(screenName) === 'search');
  await key(UP); await key(OK); await type('dream elefants'); await key(OK);
  check('search forgives typing mistakes', await until(`document.querySelectorAll('${active}.card').length===1&&/elephants/.test(document.querySelector('.search-note').textContent)`), await ev(`document.querySelector('.search-note').textContent`));
  await key(RIGHT, 6); check('RIGHT reaches the result', /Elephants/.test(await ev(focus)), await ev(focus));
  await sleep(1500);
  await shot('5-search'); await key(BACK, 2); check('BACK from search returns home', await ev(screenName) === 'home');

  // privacy policy, adult PIN
  await menu(6); check('menu opens Settings', await ev(screenName) === 'settings'); await sleep(500); await shot('6-settings');
  await ev(`IPTV.App.push(IPTV.Screens.Appearance())`); await sleep(600); await shot('9-appearance'); await key(BACK); check('back in Settings', await ev(screenName) === 'settings');
  check('settings fit on screen', await ev(`Array.prototype.every.call(document.querySelectorAll('.screen.active .focusable, .screen.active p'),function(e){return e.getBoundingClientRect().bottom<${1050 * SCALE}})`));
  await ev(`Array.prototype.filter.call(document.querySelectorAll('.screen.active .btn'),function(b){return /Privacy policy/.test(b.textContent)})[0]._onSelect()`);
  check('privacy policy fits on screen', await ev(`document.querySelector('.policy').getBoundingClientRect().bottom<${1050 * SCALE}`), await ev(`document.querySelector('.policy').getBoundingClientRect().bottom`));
  await cdp('Page.captureScreenshot').then((r) => fs.writeFileSync(path.join(dir, '..', 'iptv-privacy.png'), Buffer.from(r.result.data, 'base64')));
  await key(OK);
  const pick = `Array.prototype.filter.call(document.querySelectorAll('.screen.active .chip'),function(b){return /PIN/.test(b.textContent)})[0]._onSelect()`;
  const pin = async (v) => { await ev(pick); await key(OK); await type(v); await key(OK); await key(OK); };
  await pin('1234'); check('PIN is created and unlocks', await ev(`IPTV.Store.adultUnlocked&&IPTV.Store.pin()==='1234'`));
  await ev(`IPTV.Store.adultUnlocked=false`); await pin('9999'); check('wrong PIN stays locked', await ev(`!IPTV.Store.adultUnlocked`));
  await pin('1234'); check('right PIN unlocks', await ev(`IPTV.Store.adultUnlocked`));
  await ev(`IPTV.Store.adultUnlocked=false`); await key(BACK);
  check('home after settings', await ev(screenName) === 'home');
  await key(BACK); check('BACK on home asks to exit', /Exit/.test(await ev(`document.getElementById('dialog').textContent`)));
});
