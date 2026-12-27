// Checks "Go to", reconnecting, watch history and next episodes.   node tools/test-watch.js
'use strict';
const state = require('./sample-provider')(5191);
require('./harness').run(5185, 9337, async ({ sleep, check, cdp, ev, key, until, look, menu, count, active, screenName, focus, playing, UP, LEFT, RIGHT, DOWN, OK, BACK }) => {
  const time = `document.getElementById('video').currentTime`, has = (sel) => ev(`(document.querySelector('${sel}')||{}).textContent||''`);
  await ev(`IPTV.App.login({type:'xtream',name:'Big',server:'http://localhost:5191',username:'u',password:'p'},true)`);
  check('Home shows new movies', await until(`document.querySelectorAll('[data-group=row-new-vod] .card').length>5`), await ev(`document.body.textContent.slice(0,300)`));
  await until(`!!IPTV.App.lib.peek('series')`);
  // playing: go to, percent, reconnect
  await ev(`IPTV.App.push(IPTV.Screens.Details(IPTV.App.lib.find('vod',4)))`); await sleep(400); await key(OK); check('movie plays', await until(playing, 60000));
  await key(UP); check('UP opens "Go to"', await count('.x') === 0 && await ev(`document.querySelectorAll('.stop').length`) > 5); await key(RIGHT, 3); await sleep(300); await look('goto'); const stop = await has('.stop.focused'); await key(OK);
  check('jumps to the chosen time ' + stop, await until(`Math.abs(${time}-3*60)<8&&${playing}`, 60000), await ev(time));
  await key(53); await sleep(300); await look('seek'); check('5 jumps to the middle', await until(`Math.abs(${time}-document.getElementById('video').duration/2)<8&&${playing}`, 60000), await ev(time));
  await key(RIGHT, 2); check('seek time is shown large', /\+0:20/.test(await has('.bubble')), await has('.bubble')); await sleep(1500); await until(playing, 60000); await sleep(1000);
  await until(`document.getElementById('video').readyState>2`); const pos = await ev(time); state.down = true;
  await ev(`(function(){var v=document.getElementById('video');v.dispatchEvent(new Event('error'))})()`); await sleep(300); check('reconnecting is announced quietly', /Reconnecting/.test(await has('#player-status')) && await ev(`document.getElementById('player-card').classList.contains('hidden')`)); await look('reconnect');
  await sleep(1200); check('last picture stays', await ev(`!document.getElementById('freeze').classList.contains('hidden')`));
  check('keeps trying and shows the saved place', await until(`/Your place is saved at/.test(document.getElementById('player-status').textContent)`, 40000), await has('#player-status'));
  state.active = 1; state.down = false; await sleep(200);
  check('continues at the same second', await until(`${playing}&&Math.abs(${time}-${pos})<25`, 60000), [pos, await ev(time)]); state.active = 0;
  check('frozen picture goes when the video moves', await until(`document.getElementById('freeze').classList.contains('hidden')`, 20000)); const t1 = await ev(time); await sleep(1500); check('video moves again', await ev(time) > t1, [t1, await ev(time)]);
  await key(BACK); check('resume is offered', /Resume/.test(await ev(focus)), await ev(focus)); await look('details');

  // series: watched marks and next episode
  await ev(`IPTV.App.go('home');IPTV.App.push(IPTV.Screens.Details(IPTV.App.lib.find('series',7)))`); await until(`document.querySelectorAll('${active}.episodes .row').length===2`);
  await key(OK); await until(playing, 60000); await ev(`(function(){var v=document.getElementById('video');v.currentTime=v.duration-20})()`); await sleep(2500); await key(BACK); await sleep(300);
  check('finished episode is marked', await count('.episodes .seen') === 1); check('next episode is offered', /S1 E2/.test(await ev(focus)), await ev(focus)); await look('episodes');
  await key(OK); await until(playing, 60000); await ev(`(function(){var v=document.getElementById('video');v.currentTime=v.duration-20})()`); await sleep(2500); await key(BACK); await sleep(300);
  check('last episode leads to the next season', /S2 E1/.test(await ev(focus)), await ev(focus));
  await ev(`IPTV.App.go('home')`); await sleep(500); check('Home continues with the next episode', /Show 7.*Play next episode/.test(await has(active + '.hero')), await has(active + '.hero'));
  check('Continue watching has the movie and one entry per series', await count('[data-group=row-cw] .card') === 2, await count('[data-group=row-cw] .card')); await look('home-cw');
  // a provider that needs some seconds to release the last channel
  await ev(`IPTV.App.go('live')`); await until(`document.querySelectorAll('${active}.row').length>5`); await key(RIGHT); await key(OK); check('channel plays', await until(playing, 30000), await ev(`[document.getElementById('player-status').textContent,document.getElementById('player-card').textContent,document.getElementById('video').src,${time},IPTV.Player.isOpen(),${focus}]`));
  state.busyUntil = Date.now() + 5000; await key(UP); check('waiting for the last channel is explained', await until(`/closing the last channel/.test(document.getElementById('player-status').textContent)`, 8000), await has('#player-status')); await look('handover');
  check('the next channel starts by itself', await until(playing, 20000), await has('#player-card')); await key(BACK);
  await ev(`IPTV.Store.clearHistory(IPTV.App.profile.id)`); await ev(`IPTV.App.go('home')`); check('history can be cleared', await count('[data-group=row-cw] .card') === 0);
  state.close();
});
