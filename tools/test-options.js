// Checks the player options: picture, subtitle style, sleep timer, repeat, details, pictures on the timeline, last channel, past programs.   node tools/test-options.js
'use strict';
const provider = require('./sample-provider')(5194), fixture = require('./pc-fixture'), fs = require('fs'), path = require('path');
let pc;
require('./harness').run(5188, 9340, async ({ SCALE, sleep, check, ev, key, leave, until, look, mouse, active, playing, UP, LEFT, RIGHT, DOWN, OK, BACK }) => {
  pc = await fixture.start(47855);
  try {
  const txt = (sel) => ev(`(document.querySelector('${sel}')||{}).textContent||''`), P = '#player-panel', V = `document.getElementById('video')`, card = `document.getElementById('player-card').textContent`;
  const back = () => key(BACK), title = () => txt(P + ' h2'), row = () => txt(P + ' .row.focused'), ready = `!!(window.IPTV&&IPTV.App&&document.querySelector('.screen.active')&&!document.querySelector('#loader.boot'))`;
  const pick = async (re) => { const [i, n] = await ev(`(function(){var r=[].slice.call(document.querySelectorAll('${P} .row'));return [r.findIndex(function(x){return ${re}.test(x.textContent)}),r.findIndex(function(x){return x.classList.contains('focused')})]})()`); if (i < 0) return check('row ' + re, false, await txt(P)); await key(i > n ? DOWN : UP, Math.abs(i - n)); await key(OK); };
  const options = async () => { await key(DOWN); await key(RIGHT, 9); await key(OK); };
  const box = () => ev(`(function(){var r=${V}.getBoundingClientRect();return [r.left,r.top,r.width,r.height].map(Math.round)})()`), near = (a, b) => a.every((x, i) => Math.abs(x - b[i] * SCALE) <= 1.5);
  const shape = (w, h) => ev(`(function(){Object.defineProperty(${V},'videoWidth',{value:${w},configurable:true});Object.defineProperty(${V},'videoHeight',{value:${h},configurable:true});${V}.dispatchEvent(new Event('resize'));return 1})()`);
  const inside = (sel) => ev(`[].every.call(document.querySelectorAll('${sel}'),function(e){var r=e.getBoundingClientRect();return !r.width||(r.left>=-1&&r.right<=innerWidth+1&&r.top>=-1&&r.bottom<=innerHeight+1)})`);
  await ev(`IPTV.App.login({type:'xtream',name:'Big',server:'http://localhost:5194',username:'u',password:'p'},true)`); await until(`document.querySelectorAll('[data-group=row-new-series] .card').length>5`);

  // PC video: picture shape
  await ev(`IPTV.PC.probe('127.0.0.1:47855',5000).then(function(i){return IPTV.PC.pair(i,'${pc.code}')}).then(function(){return IPTV.PC.library()}).then(function(l){window.L=l;return 1})`);
  const open = (re) => ev(`(function(){var v=L.videos.filter(function(x){return ${re}.test(x.name)});IPTV.Player.open({kind:'pc',list:v,index:0,source:IPTV.PC.source,profileId:IPTV.App.profile.id})})()`);
  await open('/The Movie/'); check('PC video plays', await until(playing, 30000));
  await shape(3840, 1604); check('a wide film keeps its shape', near(await box(), [0, 139, 1920, 802]), await box());
  await shape(1440, 1080); check('an old 4:3 film too', near(await box(), [240, 0, 1440, 1080]), await box()); await shape(3840, 1604);
  await options(); check('Options opens', /^Options/.test(await title()) && /Original/.test(await txt(P)) && !/Audio/.test(await txt(P)), await txt(P)); await sleep(300); await look('opt-menu');
  await pick('/^Picture/'); await sleep(300); await look('opt-picture'); await key(DOWN); await key(OK); check('Zoom cuts the sides', near(await box(), [-333, 0, 2585, 1080]), await box());
  await key(DOWN); await key(OK); check('Stretch fills the screen', near(await box(), [0, 0, 1920, 1080]) && /Stretch.*On/.test(await row()), [await box(), await row()]);
  await back(); check('BACK returns to the options, with the new value', /^Options/.test(await title()) && /Picture.*Stretch/.test(await row()), await row()); await key(OK); await key(UP, 2); await key(OK); await back();

  // subtitle style
  await pick('/^Subtitle style/'); check('style shows an example at once', await ev(`document.getElementById('player-subs').textContent.length`) > 3);
  await key(OK, 2); await key(DOWN); await key(OK); await key(DOWN); await key(OK); await sleep(200); await look('opt-style');
  const css = JSON.parse(await ev(`(function(){var e=document.getElementById('player-subs'),s=getComputedStyle(e),t=getComputedStyle(e.firstChild);return JSON.stringify([s.fontSize,s.color,t.backgroundColor])})()`));
  check('size, color and background change', css[0] === '76px' && css[1] === 'rgb(255, 225, 77)' && /0\.6/.test(css[2]), css); await key(DOWN); await key(OK, 2); await sleep(200); check('position changes', await ev(`document.getElementById('player-subs').getBoundingClientRect().top`) < 120 * SCALE); await key(OK); await back(); await back();
  await sleep(6000); await look('opt-subs'); check('subtitle stays on the screen in the largest size', await inside('#player-subs'));

  // pictures on the timeline: big enough, opaque, and really loaded
  const shown = `(function(){var p=document.querySelector('#osd-bubble .still');if(!p)return false;var r=p.getBoundingClientRect(),s=getComputedStyle(p);return Math.abs(r.width-${352 * SCALE})<2&&Math.abs(r.height-${198 * SCALE})<2&&s.opacity==='1'&&/frame/.test(s.backgroundImage)&&!document.getElementById('osd-bubble').classList.contains('hidden')&&document.getElementById('player-subs').classList.contains('hidden')})()`;
  await key(RIGHT); check('picture appears above the timeline', await until(shown, 6000)); await key(RIGHT); await sleep(250); await look('opt-frames'); check('it is inside the screen', await inside('#osd-bubble, #osd-bubble .still')); await until(playing); await sleep(1200);
  await ev(`Object.defineProperty(${V},'duration',{value:600,configurable:true})`); await key(UP); await key(RIGHT); await sleep(700); check('"Go to" shows pictures too', await ev(shown)); await look('opt-goto'); await ev(`delete ${V}.duration`); await back();

  // BACK: first the bar, then the video
  const bar = "!document.getElementById('osd').classList.contains('hidden')", on = `IPTV.Player.isOpen()`, movie = async () => { await ev(`IPTV.Player.close()`); await open('/The Movie/'); await until(playing); await ev(`${V}.currentTime=5`); await sleep(500); };
  const twice = async (name) => { const seen = await ev(bar); await key(BACK); const first = await ev(`${on}&&!(${bar})&&!${V}.paused`); await sleep(1200); const calm = await ev(`${on}&&!(${bar})`); await key(BACK); check('BACK hides the bar, BACK again leaves: ' + name, seen && first && calm && !await ev(on), [seen, first, calm, await ev(on)]); };
  await movie(); await twice('just started');
  await movie(); await key(DOWN); await twice('on a button');
  await movie(); await key(RIGHT, 2); await key(BACK); await sleep(1300); check('BACK while moving forward: the video goes there, the bar stays away', await ev(`${on}&&!(${bar})&&${V}.currentTime>20`), await ev(`${V}.currentTime`)); await key(BACK); check('and the next BACK leaves', !await ev(on));
  await movie(); await ev(`Object.defineProperty(${V},'duration',{value:600,configurable:true})`); await key(UP); check('"Go to" is open', await ev(`!!document.getElementById('osd-jump')`)); await twice('in "Go to"'); await ev(`delete ${V}.duration`);
  await movie(); await options(); await key(BACK); check('BACK closes the options, the bar stays away', await ev(`${on}&&!(${bar})`) && !await txt(P)); await key(BACK); check('then BACK leaves', !await ev(on));
  await movie(); await until(`!(${bar})`, 12000); await key(BACK); check('without the bar one BACK leaves', !await ev(on));
  await movie(); await key(BACK); await mouse('mouseMoved', 700, 300); await mouse('mouseMoved', 712, 306); check('a small movement of the pointer does not bring the bar back', !await ev(bar)); await sleep(2100); await mouse('mouseMoved', 760, 330); check('later the pointer shows it again', await ev(bar));
  await movie(); await ev(`[0,1,1,1].forEach(function(r){var e=new KeyboardEvent('keydown',{keyCode:27,repeat:!!r,bubbles:true});document.dispatchEvent(e)})`); check('holding BACK only hides the bar', await ev(`${on}&&!(${bar})`)); await movie();

  // details, repeat, sleep
  await options(); await pick('/^Video details/'); await sleep(1300); const d = await txt(P); check('details show the formats', /Picture formatH\.264/.test(d) && /Sound formatAAC/.test(d) && /MP4/.test(d) && /seconds/.test(d), d); await look('opt-details'); await back();
  await pick('/^Repeat/'); check('repeat is on', /Repeat.*On/.test(await row()), await row()); await back(); await ev(`${V}.currentTime=${V}.duration-0.4`); check('video starts again', await until(`${V}.currentTime>0.2&&${V}.currentTime<10&&${playing}`, 15000), await ev(`${V}.currentTime`));
  await options(); await pick('/^Repeat/'); await pick('/^Sleep timer/'); await sleep(200); await look('opt-sleep'); await pick('/15 minutes/'); check('sleep timer confirms', /Stops at \d/.test(await txt('#toast')), await txt('#toast'));
  await ev(`window.D=Date.now;Date.now=function(){return D()+14.5*60000}`); check('one minute before, it asks', await until(`/still watching/.test(${card})`, 5000)); await look('opt-asleep'); await key(OK); check('Keep watching switches it off', await ev(`IPTV.Player.isOpen()&&!/still watching/.test(${card})`)); await ev(`Date.now=D`);
  await options(); await pick('/^Sleep timer/'); await pick('/15 minutes/'); await ev(`Date.now=function(){return D()+15*60000-2500}`); check('nobody there: playback stops, place is kept', await until(`!IPTV.Player.isOpen()`, 24000)); await ev(`Date.now=D`);
  await open('/The Movie/'); await until(playing); await options(); await pick('/^Sleep timer/'); await pick('/15 minutes/'); await ev(`IPTV.Player.close();Date.now=function(){return D()+86400000}`); await open('/The Movie/'); await until(playing); await sleep(1500); check('an old timer does not ask the next day', !/still watching/.test(await ev(card))); await ev(`Date.now=D;IPTV.Player.close()`);
  await open('/The Movie/'); await until(playing); await options(); await pick('/^Sleep timer/'); await pick('/After this video/'); await ev(`${V}.currentTime=${V}.duration-0.4`); check('stops after this video', await until(`!IPTV.Player.isOpen()`, 9000));

  // sound: language is remembered, difficult formats are explained
  const sounds = `Object.defineProperty(${V},'audioTracks',{value:[{language:'eng',enabled:true},{language:'ara',enabled:false}],configurable:true})`;
  await ev(sounds); await open('/Show S01/'); await until(playing); await options(); await pick('/^Audio.*English/'); await sleep(200); await look('opt-audio'); await pick('/Arabic/'); const enabled = `${V}.audioTracks.map(function(t){return t.enabled}).join()`; check('sound changes', await ev(enabled) === 'false,true', await ev(enabled));
  await ev(sounds); await key(RIGHT, 0); await ev(`IPTV.Player.close()`); await open('/Show S01/'); check('next video starts in the same language', await until(`${enabled}==='false,true'`, 9000), await ev(enabled)); await ev(`IPTV.Player.close();delete ${V}.audioTracks`);
  await ev(`window.TR=IPTV.PC.tracks;IPTV.PC.tracks=function(){return Promise.resolve([{type:'video',format:'HEVC',lang:'und'},{type:'audio',format:'DTS',lang:'eng'}])}`); await open('/Show S01/'); check('DTS sound is explained', await until(`/DTS sound/.test(document.getElementById('toast').textContent)`, 9000)); await sleep(300); await look('opt-dts'); check('long message fits', await inside('#toast')); await ev(`IPTV.PC.tracks=TR;IPTV.Player.close()`);
  await open('/Old recording/'); check('a video that cannot play still has working options', await until(`/cannot be played/.test(${card})`, 60000)); await ev(`IPTV.Player.close()`);

  // live: last channel, past programs
  await ev(`IPTV.App.lib.get('live').then(function(d){window.C=d.items.filter(function(c){return c.id===1||c.id===61});IPTV.Player.open({kind:'live',list:C,index:0,source:IPTV.App.source,profileId:IPTV.App.profile.id})})`); check('channel plays', await until(playing, 60000));
  await key(48); check('no last channel yet', /No other channel/.test(await txt('#toast'))); await key(UP); await sleep(900); check('second channel plays', await until(`${playing}&&/Channel 61/.test(document.getElementById('osd').textContent)`, 60000));
  await key(48); await sleep(900); check('0 goes to the last channel', await until(`${playing}&&/Channel 1$|Channel 1[^0-9]/.test(document.querySelector('.osd .title').textContent)`, 60000), await txt('.osd .title')); await sleep(300); await look('opt-live'); check('hints fit', await inside('.live-bar *'));
  await key(48); await sleep(900); check('0 again comes back', await until(`${playing}&&/Channel 61/.test(document.querySelector('.osd .title').textContent)`, 60000)); await key(RIGHT); await sleep(300); check('RIGHT opens the options of a channel', /Past programs.*Last channel.*Picture.*Sleep/.test(await txt(P)) && !/Repeat|Subtitle style/.test(await txt(P)), await txt(P)); await look('opt-live-menu');
  await key(OK); await until(`document.querySelectorAll('${P} .row').length===2`, 5000); const past = await ev(`[].map.call(document.querySelectorAll('${P} .row'),function(r){return r.textContent})`); check('past programs: newest first, only finished and kept ones', past.length === 2 && /نشرة الأخبار/.test(past[0]) && /Morning film/.test(past[1]), past); await look('opt-past');
  await key(DOWN); await key(OK); check('past program plays', await until(`${playing}&&/Morning film/.test(document.getElementById('osd').textContent)`, 60000), await txt('#osd'));
  const asked = provider.paths[provider.paths.length - 1], own = new Date(Date.now() - 3 * 3600000).toISOString(); check('it is asked for in the time of the provider', new RegExp(`^/timeshift/u/p/90/${own.slice(0, 10)}:${own.slice(11, 13)}-\\d\\d/61\\.m3u8$`).test(asked), [asked, own]); await sleep(300); await look('opt-past-plays');
  check('no subtitles search, no resume point', !/Subtitles/.test(await txt('.osd .controls'))); await key(DOWN); await key(BACK); check('first BACK only hides the bar', await ev(`IPTV.Player.isOpen()&&!(${bar})`) && /Morning/.test(await txt('#osd'))); await key(BACK); check('BACK returns to the channel', await until(`${playing}&&/Channel 61/.test(document.getElementById('osd').textContent)`, 60000)); check('history has only the channels', !/Morning/.test(await ev(`JSON.stringify(localStorage)`))); await key(BACK); check('on a channel the first BACK hides the bar', await ev(`IPTV.Player.isOpen()&&!(${bar})`)); await key(BACK); check('BACK again leaves the player', !await ev(`IPTV.Player.isOpen()`));

  // Arabic
  await ev(`IPTV.Store.setSetting('lang','ar');location.reload()`); await sleep(900); await until(ready); await sleep(1200); await ev(`IPTV.PC.library().then(function(l){window.L=l;return 1})`); await open('/The Movie/'); await until(playing, 30000); await key(DOWN); await key(RIGHT, 9); await key(OK); await sleep(300); check('Arabic options', /^خيارات/.test(await title()), await title()); await look('opt-ar-menu'); await pick('/شكل الترجمة/'); await sleep(300); await look('opt-ar-style'); await back(); await pick('/مؤقت النوم/'); await sleep(200); await look('opt-ar-sleep'); await back(); await pick('/تفاصيل/'); await back(); await pick('/^الصورة/'); await back(); await back(); await ev(`IPTV.Player.close()`);
  check('nothing is missing in Arabic', await ev(`Object.keys(IPTV.i18n.missing).length`) === 0, await ev(`Object.keys(IPTV.i18n.missing)`));
  } finally { await pc.stop(); provider.close(); }
});
