// Checks the player and lists with a sample provider: TV guide, series, broken channel, busy subscription.   node tools/test-player.js
'use strict';
require('./harness').run(5183, 9335, async ({ PORT, sleep, check, ev, key, leave, until, look, menu, count, active, screenName, focus, playing, UP, RIGHT, DOWN, OK, BACK }) => {
  await ev(`IPTV.App.login({type:'m3u',name:'Test',url:'http://localhost:${PORT}/test.m3u'},true)`); await until(`${screenName}==='home'`);
  // sample provider: TV guide, series, broken channel, busy subscription
  await ev(`(function(){
    var t=Date.now(), mp4='https://media.w3.org/2010/05/sintel/trailer.mp4', real=IPTV.App.source; window.realSource=real; window.acc={maxConn:1,activeConn:0};
    var ch=[]; for(var i=0;i<300;i++) ch.push({type:'live',id:'c'+i,num:i+1,name:['News One','Sport Live','Cinema Gold','Kids Planet','Music Box'][i%5]+' '+(i+1),cat:'g'+(i%12)});
    var eps=[1,2,3].map(function(n){return {id:'e'+n,num:n,season:1,title:'Part '+n,duration:'00:24:10'}});
    var cats=[]; for(var c=0;c<12;c++) cats.push({id:'g'+c,name:'Category '+(c+1)});
    IPTV.App.source={ categories:function(){return Promise.resolve(cats)}, streams:function(k){return Promise.resolve(k==='live'?ch:k==='series'?[{type:'series',id:'s1',name:'Sample Series',cat:'g0',plot:'A sample story.'}]:[])},
      forget:function(){}, shortEpg:function(){return Promise.resolve([{title:'Evening News',desc:'The main stories of the day.',start:new Date(t-9e5),end:new Date(t+9e5)},{title:'Weather',desc:'',start:new Date(t+9e5),end:new Date(t+12e5)}])},
      seriesInfo:function(it){return Promise.resolve({info:{plot:'A sample story.',genre:'Drama',year:'2024'},seasons:[{num:1,episodes:eps},{num:2,episodes:eps.map(function(e){return {id:'f'+e.num,num:e.num,season:2,title:e.title}})}]})},
      vodInfo:function(){return Promise.resolve({})}, episodeUrl:function(){return mp4}, streamUrl:function(it){return it.id==='c0'?'http://localhost:${PORT}/none.m3u8':mp4}, diagnose:function(){return Promise.resolve(window.acc)} };
  })()`);
  await menu(1); await until(`document.querySelectorAll('${active}.row').length>5`); await key(RIGHT); await sleep(900);
  check('TV guide shows now and next', /On now.*Evening News.*Next.*Weather/.test(await ev(`document.querySelector('.guide').textContent`))); await look('guide');
  await key(OK); check('broken channel explains itself', await until(`/not available/.test(document.getElementById('player-card').textContent)`, 40000)); await sleep(600); await look('error');
  await ev(`window.acc.activeConn=1`); await key(OK); check('busy subscription is explained', await until(`/in use/.test(document.getElementById('player-card').textContent)`, 40000));
  await key(RIGHT); await key(OK); check('another channel can be chosen', await ev(`document.querySelectorAll('#player-panel .row').length`) === 10);
  await key(UP); check('list wraps to the last channel', /300/.test(await ev(`document.querySelector('#player-panel .row.focused').textContent`))); await look('panel300');
  await key(DOWN, 2); await key(OK); check('playback recovers on the new channel', await until(playing));
  await leave(); await key(BACK, 2); await menu(3); await until(`document.querySelectorAll('${active}.card').length===1`); await key(RIGHT); await key(OK);
  await until(`document.querySelectorAll('${active}.episodes .row').length===3`); await sleep(500); await look('series');
  await key(OK); check('episode plays', await until(playing), await ev(`(function(){var v=document.getElementById('video');return [v.currentSrc,v.readyState,v.networkState,v.paused,v.currentTime,v.videoWidth,v.error&&v.error.message,document.getElementById('player-status').textContent,document.getElementById('player-card').textContent,document.getElementById('osd').textContent,IPTV.Player.isOpen(),document.getElementById('dialog').textContent]})()`));
  await key(DOWN); await look('episode'); await key(UP);
  await ev(`document.getElementById('video').currentTime=document.getElementById('video').duration-0.5`);
  check('next episode is offered', await until(`/Next episode/.test(document.getElementById('player-card').textContent)`, 40000)); await look('next');
  check('next episode starts by itself', await until(`/episode 2/.test(document.getElementById('osd').textContent)&&${playing}`, 40000));
  await leave(); check('finished episode is not kept, app returns to the series', await ev(screenName) === 'details' && !await ev(`IPTV.Player.isOpen()`)); await key(BACK, 3);
  await ev(`IPTV.App.source=window.realSource;1`);
  check('home after series', await ev(screenName) === 'home');
});
