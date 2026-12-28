/* Full-screen player using the TV's native <video> pipeline (plays HLS, MP4, MKV, TS on webOS).
 *
 * Player.open(opts):
 *   kind      'live' | 'vod' | 'episode' | 'pc' (video of the connected computer, pc.js)
 *   list      array of items/episodes to go through (live: channels, episode: season, pc: folder)
 *   index     position of the current entry in list
 *   source    content source (api.js)
 *   profileId for saving resume points
 *   series    series item (episodes only, for "continue watching")
 *   after     first episode of the next season (episodes only, for "continue watching")
 *   startAt   seconds to start from (vod/episode)
 *   onClose   callback(entry that was playing last) when the user leaves the player
 *
 * What is on top of the video, one at a time: card (error / next episode) > panel (channel, episode
 * or track list) > OSD (info bar). While something is wrong a small status line is shown at the top.
 */
(function () {
  'use strict';
  var IPTV = window.IPTV, T = IPTV.t, u = IPTV.util, h = u.h, Store = IPTV.Store;

  var KEY = { LEFT: 37, UP: 38, RIGHT: 39, DOWN: 40, ENTER: 13, BACK: 461, ESC: 27, YELLOW: 405,
    PLAY: 415, PAUSE: 19, PLAYPAUSE: 10252, STOP: 413, FF: 417, RW: 412, CH_UP: 33, CH_DOWN: 34 };

  // The list of recent channels lies on the side where the page starts: LEFT opens it, in Arabic RIGHT.
  var START = IPTV.rtl ? KEY.RIGHT : KEY.LEFT;
  var EPISODE = /s\d{1,2}\s*\.?e\d{1,3}|\bep?(isode)?\.?\s*\d+|\b\d{1,2}x\d{1,3}\b/i;   // file names of a series: offer the next one
  var RETRY_DELAYS = [1, 2, 3, 5, 8, 10];    // seconds between reconnect attempts; the last one repeats
  var GIVE_UP = 300000;                      // a broken connection is repaired for five minutes
  var STALL_START = 25, STALL_PLAYING = 15, STALL_MAX = 60, STALL_HANDOVER = 6;  // seconds without progress before we reconnect
  var PANEL_ROWS = 10, NEXT_EPISODE_SECONDS = 8;

  var video, freezeEl, playerEl, osdEl, spinner, statusEl, panelEl, cardEl, subsEl, tuneEl;
  var o = null;            // current options
  var osdTimer = null, saveTimer = null, seekTimer = null, numTimer = null, tickTimer = null, zapTimer = null, retryTimer = null;
  var quietUntil = 0;      // after BACK hid the bar: small movements of the Magic Remote do not bring it back
  var pendingSeek = null;  // target time while the user is pressing left/right
  var seekPresses = 0;
  var numBuffer = '';
  var button = null;       // focused control of the info bar (data-act), or null = the timeline
  var panel = null, card = null;
  var tune = false;        // the bar that moves the subtitles in time
  var jump = null;         // "Go to" strip: {stops:[seconds], idx}
  var subs = noSubs();     // subtitle files next to a PC video, and online ones (subtitles.js)
  // state of the current stream
  var st = {};
  var sleepAt = 0;         // time when playback stops by itself, or 'end' = after this video
  var liveNow = null, liveBefore = null;     // channels that really played: {pid, item}
  var shot = {};           // picture of a PC video for the timeline: {id, url, at, want, busy, bad}
  var hoverAt = null;      // time under the pointer
  var previewing = false;  // a picture is above the timeline, where the subtitle would be
  var styling = false;     // the subtitle style is being chosen: show an example
  var leftAt = 0;          // when the stream before this one was left

  function noSubs() { return { list: [], on: -1, cues: [], timer: null, shift: 0, key: '', rec: { subs: [], pick: '', shift: {} } }; }

  function resetStream(startAt) {
    st = { started: false, triedAlt: false, attempt: 0, startPos: startAt || 0, lastPos: startAt || 0,
      lastTime: -1, movedAt: Date.now(), goodSince: 0, userPaused: false, waitingNet: false, failed: false,
      brokeAt: 0, checking: false, busy: false, buffer: 0, bufferAt: 0, logged: false };
  }

  function init() {
    video = document.getElementById('video');
    freezeEl = document.getElementById('freeze');
    playerEl = document.getElementById('player');
    osdEl = document.getElementById('osd');
    spinner = document.getElementById('player-spinner');
    statusEl = document.getElementById('player-status');
    panelEl = document.getElementById('player-panel');
    cardEl = document.getElementById('player-card');
    subsEl = document.getElementById('player-subs');
    tuneEl = document.getElementById('player-tune');

    video.addEventListener('waiting', function () { spin(true); });
    video.addEventListener('playing', onPlaying);
    video.addEventListener('canplay', function () { spin(false); });
    video.addEventListener('loadedmetadata', function () {
      placeVideo();
      if (o && o.kind !== 'live' && st.startPos > 0) { try { video.currentTime = st.startPos; } catch (e) {} }
    });
    video.addEventListener('timeupdate', function () { if (o && o.kind !== 'live' && osdVisible()) renderProgress(); });
    video.addEventListener('resize', placeVideo); window.addEventListener('resize', placeVideo);
    video.addEventListener('ended', onEnded);
    if (video.audioTracks && video.audioTracks.addEventListener) video.audioTracks.addEventListener('addtrack', function () { if (o && st.once) chooseAudio(); });     // some TVs report the languages late
    video.addEventListener('error', onError);
    window.addEventListener('online', function () { if (o && (st.waitingNet || st.failed)) retryNow(); });

    // Magic Remote: moving the pointer shows the info bar, clicking a control uses it, clicking the picture acts like OK.
    playerEl.addEventListener('mousemove', function (e) {
      if (!o || pendingSeek !== null || (!osdVisible() && !panel && !card && Date.now() < quietUntil)) return;
      var b = closest(e.target, '[data-i]');
      if (panel) { if (b && panel.idx !== Number(b.getAttribute('data-i'))) { panel.idx = Number(b.getAttribute('data-i')); renderPanel(); } return; }
      if (card) { if (b && card.idx !== Number(b.getAttribute('data-i'))) { card.idx = Number(b.getAttribute('data-i')); renderCard(); } return; }
      if (tune) return;
      if (!osdVisible()) showOsd(); else keepOsd();
      var line = closest(e.target, '.progress');     // the time under the pointer
      if (line && isFinite(video.duration)) { var r = line.getBoundingClientRect(); hoverAt = video.duration * Math.max(0, Math.min(1, (e.clientX - r.left) / r.width)); bubble(hoverAt); } else { hoverAt = null; bubble(null); }
    });
    playerEl.addEventListener('wheel', function (e) {
      if (panel) { panel.top += e.deltaY > 0 ? 3 : -3; clampPanel(); panel.idx = Math.max(panel.top, Math.min(panel.top + panel.rows - 1, panel.count - 1, panel.idx)); renderPanel(); }
    });
    playerEl.addEventListener('click', function (e) {
      if (!o) return;
      var b = closest(e.target, '[data-i]');
      if (panel) { if (b) { panel.idx = Number(b.getAttribute('data-i')); pickPanel(); } else if (!closest(e.target, '#player-panel')) closePanel(); return; }
      if (card) { if (b) pickCard(Number(b.getAttribute('data-i'))); return; }
      var tb = closest(e.target, '[data-tune]');
      if (tune) { if (tb) shiftBy(Number(tb.getAttribute('data-tune'))); return; }
      var j = closest(e.target, '[data-jump]');
      if (j) { jump.idx = Number(j.getAttribute('data-jump')); pickJump(); return; }
      var a = closest(e.target, '[data-act]');
      if (a) { act(a.getAttribute('data-act')); return; }
      var line = closest(e.target, '.progress');
      if (line && isFinite(video.duration)) {
        var r = line.getBoundingClientRect();
        seekTo(video.duration * Math.max(0, Math.min(1, (e.clientX - r.left) / r.width)), 0);
        return;
      }
      if (o.kind === 'live') openChannels(); else togglePause();
    });
    document.addEventListener('visibilitychange', function () {
      if (!o) return;
      if (document.hidden) {
        saveResume();
        if (o.kind === 'live') { clearTimeout(retryTimer); retryTimer = null; stop(); }   // also frees the provider connection
        else video.pause();
      } else if (o.kind === 'live') load(0);                 // rejoin the live stream
      else { st.userPaused = true; showOsd(); }
    });
  }

  function closest(el, sel) { return el && el.closest ? el.closest(sel) : null; }
  function hasList() { return (o.kind === 'episode' || o.kind === 'pc') && o.list.length > 1; }
  function current() { return o.list[o.index]; }
  function spin(on) { spinner.classList.toggle('hidden', !on || !!card); }
  function setStatus(text) { statusEl.textContent = text || ''; statusEl.classList.toggle('hidden', !text); }
  function play() { var p = video.play(); if (p && p.catch) p.catch(function () {}); }

  /* ---------------- loading a stream ---------------- */
  function load(startAt) {
    var entry = current();
    if (video.getAttribute('src')) leftAt = Date.now();
    resetStream(startAt); unfreeze(); jump = null;
    clearTimeout(retryTimer); retryTimer = null;
    clearTimeout(zapTimer); zapTimer = null;
    clearTimeout(seekTimer); pendingSeek = null; hoverAt = null;
    if (o.source.pc) readTracks(entry);
    closeCard(); setStatus('');
    attach();
    showOsd();
    if (o.kind === 'live') loadEpg(entry);
    loadSubtitles(entry);
  }

  /* ---------------- shape of the picture ----------------
     The TV ignores object-fit and some models stretch wide films to the whole element, so the element itself gets the shape of the film. */
  function pictureKey() { return o.kind === 'live' ? 'pictureLive' : 'picture'; }
  function videoBox() {
    var W = window.innerWidth, H = window.innerHeight, vw = video.videoWidth, vh = video.videoHeight, mode = o ? Store.settings()[pictureKey()] : 'fit';
    if (!vw || !vh || mode === 'stretch' || Math.abs(vw / vh / (W / H) - 1) < 0.015) return { x: 0, y: 0, w: W, h: H };
    var s = mode === 'zoom' ? Math.max(W / vw, H / vh) : Math.min(W / vw, H / vh), w = Math.round(vw * s), hh = Math.round(vh * s);
    return { x: Math.round((W - w) / 2), y: Math.round((H - hh) / 2), w: w, h: hh };
  }
  function placeVideo() {
    var b = videoBox(), s = video.style;
    s.left = b.x + 'px'; s.top = b.y + 'px'; s.width = b.w + 'px'; s.height = b.h + 'px';
  }

  /** Keep the last picture on the screen while the stream is opened again. A TV that does not allow this shows black, as before. */
  function freeze() {
    if (!st.started || o.kind === 'pc' && !video.videoWidth || !video.videoWidth || video.readyState < 2) return;
    try {
      var b = videoBox();
      freezeEl.width = window.innerWidth; freezeEl.height = window.innerHeight;
      freezeEl.getContext('2d').drawImage(video, b.x, b.y, b.w, b.h);
      freezeEl.classList.remove('hidden');
    } catch (e) { unfreeze(); }
  }
  function unfreeze() { if (freezeEl.classList.contains('hidden')) return; freezeEl.classList.add('hidden'); freezeEl.width = freezeEl.height = 1; }

  function attach() {
    var entry = current();
    freeze();
    st.buffer = 0; st.bufferAt = Date.now();
    st.movedAt = Date.now(); st.lastTime = -1;
    spin(true);
    video.src = o.kind === 'episode' ? o.source.episodeUrl(entry) : o.source.streamUrl(entry, st.triedAlt);
    video.load();
    play();
  }

  /** Providers that allow one device count a stream for some seconds after it was left; the next one is refused until then. */
  function handover() { return !st.started && Date.now() - leftAt < 14000 && Number((IPTV.App.account || {}).maxConn) === 1 && !!o.source.diagnose && !o.source.pc; }

  function stop() {
    if (video.getAttribute('src')) leftAt = Date.now();
    try { video.pause(); } catch (e) {}
    video.removeAttribute('src');
    try { video.load(); } catch (e) {}
  }

  function onPlaying() {
    if (!o || !video.getAttribute('src')) return;
    st.started = true; st.goodSince = Date.now(); st.movedAt = Date.now();
    spin(false); setStatus(''); unfreeze();
    if (o.kind === 'live' && (!liveNow || liveNow.pid !== o.profileId || String(liveNow.item.id) !== String(current().id))) { liveBefore = liveNow; liveNow = { pid: o.profileId, item: current() }; }
    if (!st.once) { st.once = true; chooseAudio(); warnAboutSound(); shoot(video.currentTime); }
    if (osdVisible()) showOsd();
  }

  /* ---------------- keeping the stream alive ---------------- */

  /** Once a second: notice a frozen picture, count down cards, forget old failures when all is well. */
  function tick() {
    if (!o) return;
    if (typeof sleepAt === 'number' && sleepAt && Date.now() > sleepAt - 60000) {
      if (!card) askSleep();
      else if (!card.sleep && Date.now() > sleepAt) { stopForSleep(false); return; }     // another message was open the whole minute
    }
    if (panel && panel.live1s) renderPanel();
    if (card && card.seconds) { if (--card.seconds <= 0) pickCard(0); else renderCard(); return; }
    if (card || document.hidden || retryTimer || zapTimer || st.checking) return;
    if (st.waitingNet) { if (navigator.onLine !== false) retryNow(); else if (Date.now() - st.movedAt > GIVE_UP) fail(); return; }
    if (st.userPaused || pendingSeek !== null) { st.movedAt = Date.now(); return; }
    var t = video.currentTime;
    if (t !== st.lastTime && video.readyState > 2) {
      st.lastTime = t; st.movedAt = Date.now();
      if (o.kind !== 'live' && t > 0) { st.lastPos = st.startPos = t; }
      if (st.goodSince && Date.now() - st.goodSince > 10000) {
        st.attempt = 0; st.brokeAt = 0; st.busy = false;
        if (o.kind === 'live' && !st.logged) { st.logged = true; Store.addHistory(o.profileId, current()); }
      }
      return;
    }
    var stuck = (Date.now() - st.movedAt) / 1000;
    if (stuck > 1.5) spin(true);
    if (stuck > 6 && st.started) setStatus(navigator.onLine === false ? T('No internet connection') : T('Slow connection. Buffering…'));
    // Data still arriving means a slow connection, not a broken one: starting again would only lose what is there.
    var end = 0;
    try { if (video.buffered.length) end = video.buffered.end(video.buffered.length - 1); } catch (e) { /* not ready */ }
    if (end > st.buffer + 0.1) { st.buffer = end; st.bufferAt = Date.now(); }
    var quiet = (Date.now() - Math.max(st.movedAt, st.bufferAt)) / 1000;
    if (quiet > (st.started ? STALL_PLAYING : handover() ? STALL_HANDOVER : STALL_START) || stuck > STALL_MAX) recover();
  }

  function onError() {
    if (!o || !video.getAttribute('src') || card) return;
    if ((o.kind === 'live' || o.past) && !st.started && !st.triedAlt && !handover()) {
      st.triedAlt = true;    // some providers only serve .ts or only .m3u8: try the other one first
      attach();
      return;
    }
    recover();
  }

  /** The stream broke: connect again by itself, continuing a movie from the same second. */
  function recover() {
    if (!o || retryTimer || card || st.checking) return;
    saveResume();
    if (navigator.onLine === false) {
      if (!st.waitingNet) { st.waitingNet = true; st.movedAt = Date.now(); }
      spin(true); setStatus(T('No internet connection. Playback continues when it is back.'));
      return;
    }
    if (!st.brokeAt) st.brokeAt = Date.now();
    if (st.started ? Date.now() - st.brokeAt > GIVE_UP : st.attempt >= 2 && !handover()) { fail(); return; }
    var wait = RETRY_DELAYS[Math.min(st.attempt++, RETRY_DELAYS.length - 1)], me = st;
    st.goodSince = 0;
    spin(!st.started);
    setStatus(handover() ? T('Your provider is still closing the last channel. One moment…') : !st.started ? T('Trying again…') : st.busy ? T('Your provider says your subscription is in use. Waiting for it…') : st.attempt < 4 ? T('Reconnecting…')
      : o.kind === 'live' ? T('Still reconnecting. Playback starts again by itself.') : T('Still reconnecting. Your place is saved at {0}.', u.fmtTime(st.lastPos)));
    retryTimer = setTimeout(function () {
      retryTimer = null;
      if (!o || me !== st) return;
      // The picture stays as long as the video is not touched, so first ask whether the server answers at all.
      if (!st.started || st.attempt < 2 || !o.source.diagnose) { attach(); return; }
      st.checking = true;
      within(o.source.diagnose(), 8000).then(function (a) {
        if (!o || me !== st) return;
        st.checking = false;
        st.busy = !!a && Number(a.maxConn) > 0 && Number(a.activeConn) >= Number(a.maxConn) && st.attempt > 2;
        attach();
      }, function () { if (o && me === st) { st.checking = false; recover(); } });
    }, wait * 1000);
  }
  function within(p, ms) { return new Promise(function (ok, no) { p.then(ok, no); setTimeout(function () { no(new Error('timeout')); }, ms); }); }

  function retryNow() {
    var started = st.started, pos = st.startPos;
    clearTimeout(retryTimer); retryTimer = null;
    closeCard(); resetStream(pos);
    st.started = started;
    setStatus(started ? T('Reconnecting…') : '');
    attach();
  }

  /** Give up, find out why, and offer something useful to do. */
  function fail() {
    var live = o.kind === 'live', entry = current(), me = o;
    st.failed = true; st.waitingNet = false;
    stop(); unfreeze(); setStatus(''); closePanel(); hideOsd();
    var buttons = [{ label: T('Try again'), action: retryNow }];
    if (live && o.list.length > 1) buttons.push({ label: T('Choose another channel'), action: openChannels, keep: true });
    if (hasList() && o.index < o.list.length - 1) buttons.push({ label: o.kind === 'pc' ? T('Next video') : T('Next episode'), action: function () { go(o.index + 1); } });
    buttons.push({ label: T('Back'), action: function () { Player.close(); } });
    var name = entry.name || entry.title;
    function show(title, text) { if (o === me && current() === entry && st.failed && (!card || card.error)) openCard({ title: title, text: text, buttons: buttons, error: true, idx: card ? card.idx : 0 }); }

    if (navigator.onLine === false) { show(T('No internet connection'), T('Check the network of your TV. Playback starts again when the connection is back.')); return; }
    show(live ? T('This channel is not available') : T('This video cannot be played'),
      live ? T('“{0}” is probably offline. Try again later or choose another channel.', name)
        : o.source.pc ? T('This TV may not support the format of “{0}”, or the file was moved.', name) + (st.tracks && st.tracks.length ? ' ' + T('Its format: {0}.', formats()) : '')
        : T('The file may be missing from your provider, or this TV may not support its format.'));
    // The provider's account page tells us more, without opening another stream.
    if (o.source.diagnose) o.source.diagnose().then(function (a) {
      if (a && Number(a.maxConn) > 0 && Number(a.activeConn) >= Number(a.maxConn)) {
        show(T('Your subscription may be in use'), T('Devices allowed at a time: {0}. Stop playback on the other device, wait a moment, then try again.', a.maxConn));
      }
    }, function (e) { show(!o || !o.source.pc ? T('Your provider reports a problem') : e.code === 'offline' ? T('Your PC cannot be reached') : T('Your PC reports a problem'), u.errText(e)); });
  }

  function onEnded() {
    if (!o || card) return;
    // A live channel never really ends, and a movie that ends long before its end was cut off.
    if (o.kind === 'live' || (isFinite(video.duration) && video.currentTime < video.duration - 60)) { recover(); return; }
    if (o.repeat) { st.movedAt = Date.now(); video.currentTime = 0; play(); return; }
    finished();
    if (sleepAt === 'end') { stopForSleep(true); return; }
    var next = hasList() ? o.list[o.index + 1] : null;
    if (next && (o.kind === 'episode' || (EPISODE.test(next.name) && EPISODE.test(current().name)))) {
      hideOsd(); closePanel();
      openCard({ title: T('Next episode'), text: o.kind === 'pc' ? next.name : T('Episode {0}', next.num) + (next.title ? ': ' + next.title : ''), seconds: NEXT_EPISODE_SECONDS, buttons: [
        { label: T('Play now'), action: function () { go(o.index + 1); } },
        { label: o.kind === 'pc' ? T('Back') : T('Back to the series'), action: function () { Player.close(true); } }
      ] });
      return;
    }
    Player.close(true);
  }

  /* ---------------- card: errors and "next episode" ---------------- */
  function openCard(c) { card = c; card.idx = card.idx || 0; renderCard(); spin(false); }
  function closeCard() { card = null; cardEl.classList.add('hidden'); cardEl.innerHTML = ''; }
  function renderCard() {
    cardEl.innerHTML = '';
    cardEl.classList.toggle('hidden', !card);
    if (!card) return;
    cardEl.appendChild(h('div.box', null, [h('h2', { text: card.title }), h('p', { text: card.text }),
      h('div.actions', null, card.buttons.map(function (b, i) {
        return h('div.btn' + (i === card.idx ? '.focused' : ''), { 'data-i': String(i),
          text: b.label + (i === 0 && card.seconds ? ' (' + card.seconds + ')' : '') });
      }))]));
  }
  function pickCard(i) {
    var b = card && card.buttons[i];
    if (!b) return;
    if (!b.keep) closeCard();
    b.action();
  }

  /* ---------------- panel: channels, episodes, audio, subtitles ---------------- */

  /** p: {title, count, row(i) -> [elements], idx, now, pick(i), fav?} Only the visible rows are drawn, so 20,000 channels are fine. */
  function openPanel(p) {
    hideOsd(); u.toast('', 1);      // an old message would stay on top of the list
    panel = p; panel.rows = p.rows || PANEL_ROWS;
    panel.top = p.idx - 4;
    clampPanel(); renderPanel(); drawSubtitle();
  }
  function closePanel() { panel = null; styling = false; panelEl.classList.add('hidden'); panelEl.innerHTML = ''; drawSubtitle(); }
  function clampPanel() { panel.top = Math.max(0, Math.min(panel.count - panel.rows, panel.top)); }
  function movePanel(step) {
    var n = panel.idx + step;
    if (Math.abs(step) === 1) n = (n + panel.count) % panel.count;   // wrap around at the ends
    panel.idx = Math.max(0, Math.min(panel.count - 1, n));
    if (panel.idx < panel.top + 1) panel.top = panel.idx - 1;
    if (panel.idx > panel.top + panel.rows - 2) panel.top = panel.idx - panel.rows + 2;
    clampPanel(); renderPanel();
  }
  function renderPanel() {
    panelEl.innerHTML = '';
    panelEl.className = panel.cls || '';
    panelEl.appendChild(h('div.head', null, [h('h2', { text: panel.title }), panel.count > panel.rows ? h('span', { text: T('{0} of {1}', panel.idx + 1, panel.count) }) : null]));
    for (var i = panel.top; i < Math.min(panel.count, panel.top + panel.rows); i++) {
      var row = h('div.row' + (i === panel.idx ? '.focused' : '') + (i === panel.now ? '.now' : ''), { 'data-i': String(i) }, panel.row(i));
      if (i === panel.now) row.appendChild(h('div.dur', { text: panel.nowLabel || T('Playing') }));
      panelEl.appendChild(row);
    }
    if (panel.alert) panelEl.appendChild(h('div.alert', null, [h('b', { text: panel.alert[0] }), h('p', { text: panel.alert[1] })]));
    if (panel.hint) panelEl.appendChild(h('div.foot', null, panel.hint()));
  }
  /** Usually the panel closes when something is picked; with stay the pick decides. */
  function pickPanel() { var p = panel; if (!p.stay) closePanel(); p.pick(p.idx); }

  function openChannels() {
    openPanel({
      title: T('Channels'), count: o.list.length, idx: o.index, now: st.failed ? -1 : o.index, live: true,
      row: function (i) {
        var c = o.list[i];
        return [h('div.num', { text: c.num ? String(c.num) : '' }), u.channelLogo(c), h('div.n', { dir: 'auto', text: c.name }),
          Store.isFav(o.profileId, c) ? u.icon('star', 24, true) : null];
      },
      hint: function () { return [h('b', { text: 'OK' }), T('Watch'), h('span.yellow'), T('Favorite')]; },
      pick: function (i) { if (i !== o.index || st.failed) go(i); else showOsd(); }
    });
  }

  /** LEFT on live TV: back to the channels of before. */
  function openRecent() {
    var now = current(), list = Store.history(o.profileId, 'live').map(function (x) { return x.item; }).filter(function (c) { return String(c.id) !== String(now.id); });
    if (!list.length) { showOsd(); return; }
    openPanel({
      title: T('Recent channels'), count: list.length, idx: 0, now: -1,
      row: function (i) { return [h('div.num', { text: list[i].num ? String(list[i].num) : '' }), u.channelLogo(list[i]), h('div.n', { dir: 'auto', text: list[i].name })]; },
      pick: function (i) {
        switchTo(list[i], list);
      }
    });
  }
  function switchTo(c, others) {
    var at = o.list.findIndex(function (x) { return String(x.id) === String(c.id); });
    if (at < 0) { o.list = [current()].concat(others); at = o.list.indexOf(c); }     // from another category
    go(at);
  }
  /** The channel watched before this one; pressing again comes back. */
  function lastChannel() {
    var b = o.kind === 'live' && [liveBefore, liveNow].filter(function (x) { return x && x.pid === o.profileId && String(x.item.id) !== String(current().id); })[0];
    return b ? b.item : null;
  }
  function goLast() { var c = lastChannel(); if (c) switchTo(c, [c]); else { u.toast(T('No other channel was watched yet'), 2000); showOsd(); } }

  function openEpisodes() {
    openPanel({
      title: o.kind === 'pc' ? T('Videos') : T('Season {0}', current().season), count: o.list.length, idx: o.index, now: o.index,
      row: function (i) { return o.kind === 'pc' ? [h('div.n', { dir: 'auto', text: o.list[i].name })] : [h('div.num', { text: String(o.list[i].num) }), h('div.n', { dir: 'auto', text: o.list[i].title }),
        Store.isWatched(o.profileId, 'ep:' + o.list[i].id) ? u.icon('check', 24) : null]; },
      pick: function (i) { if (i !== o.index) go(i); else showOsd(); }
    });
  }

  /* Audio and subtitle choices appear only when the TV reports them for this video. */
  function tracks(kind) {
    var list = kind === 'audio' ? video.audioTracks : video.textTracks, out = [];
    for (var i = 0; list && i < list.length; i++) out.push(list[i]);
    return out;
  }
  var LANG2 = { ara: 'ar', eng: 'en', fra: 'fr', fre: 'fr', deu: 'de', ger: 'de', tur: 'tr', spa: 'es', ita: 'it', rus: 'ru', hin: 'hi', urd: 'ur', per: 'fa', fas: 'fa', kur: 'ku', ukr: 'uk', dut: 'nl', nld: 'nl', pol: 'pl', gre: 'el', ell: 'el', swe: 'sv', jpn: 'ja', kor: 'ko', por: 'pt-pt', pt: 'pt-pt', chi: 'zh-cn', zho: 'zh-cn', zh: 'zh-cn', und: '' };
  function langCode(l) { l = String(l || '').toLowerCase().split('-')[0]; return LANG2[l] === undefined ? l : LANG2[l]; }
  function trackName(t, i) {
    return [IPTV.Subs.langName(langCode(t.language)), t.label].filter(function (x, k, a) { return x && a.indexOf(x) === k; }).join(T(', ')) || T('Track {0}', i + 1);
  }

  /* ---------------- options: everything that is not needed all the time ---------------- */
  var PICTURES = [{ id: 'fit', name: T('Original'), more: T('The whole picture in its own shape') }, { id: 'zoom', name: T('Zoom'), more: T('Fills the screen, the edges are cut') }, { id: 'stretch', name: T('Stretch'), more: T('Fills the screen, the shape changes') }];
  var STYLE = [
    { key: 'subsSize', name: T('Size'), list: [['s', T('Small')], ['m', T('Normal')], ['l', T('Large')], ['xl', T('Very large')]] },
    { key: 'subsColor', name: T('Color'), list: [['white', T('White')], ['yellow', T('Yellow')], ['green', T('Green')], ['blue', T('Light blue')]] },
    { key: 'subsBack', name: T('Background'), list: [['none', T('None')], ['shade', T('Half transparent')], ['solid', T('Black')]] },
    { key: 'subsPlace', name: T('Position'), list: [['low', T('Bottom')], ['mid', T('A little higher')], ['top', T('Top')]] }];
  function nameIn(list, id) { return (list.filter(function (x) { return (x.id || x[0]) === id; })[0] || list[0]).name || ((list.filter(function (x) { return x[0] === id; })[0] || list[0])[1]); }

  /** Panel with rows {name, more, icon, pick}; it stays open and the pick decides what comes next. */
  function openRows(title, rows, idx, back, now) {
    openPanel({ title: title, cls: 'subtitle-list', stay: true, count: rows.length, idx: idx || 0, now: now === undefined ? -1 : now, nowLabel: T('On'), back: back,
      row: function (i) { var r = rows[i]; return [r.icon ? u.icon(r.icon, 28) : null, h('div.n', null, [r.name, r.more ? h('div.release', { dir: 'auto', text: r.more }) : null])]; },
      pick: function (i) { if (rows[i].pick) rows[i].pick(); } });
  }
  function leavePanel() { closePanel(); showOsd(); }

  function openOptions(idx) {
    var live = o.kind === 'live', sounds = tracks('audio'), set = Store.settings(), rows = [], before = lastChannel();
    function add(name, more, icon, open) { var at = rows.length; rows.push({ name: name, more: more, icon: icon, pick: function () { open(function () { openOptions(at); }); } }); }
    if (live && current().arch && o.source.archive) add(T('Past programs'), T('Watch what was on before'), 'rewind', openPast);
    if (before) add(T('Last channel'), before.name, 'back', function () { closePanel(); goLast(); });
    add(T('Picture'), nameIn(PICTURES, set[pictureKey()]), 'picture', openPicture);
    if (sounds.length > 1) add(T('Audio'), sounds.filter(function (t) { return t.enabled; }).map(function (t) { return trackName(t, sounds.indexOf(t)); })[0] || '', 'sound', openAudio);
    if ((live || o.past) && tracks('text').length) add(T('Subtitles'), '', 'letters', openSubtitles);
    if (!live && !o.past) add(T('Subtitle style'), STYLE.slice(0, 2).map(function (x) { return nameIn(x.list, set[x.key]); }).join(T(', ')), 'letters', function (back) { openStyle(0, back); });
    add(T('Sleep timer'), sleepText(), 'clock', openSleep);
    if (!live && !o.past) add(T('Repeat this video'), o.repeat ? T('On') : T('Off'), 'repeat', function (back) { o.repeat = !o.repeat; back(); });
    add(T('Video details'), '', 'info', openDetails);
    openRows(T('Options'), rows, idx);
  }

  function openPicture(back) {
    var now = PICTURES.map(function (p) { return p.id; }).indexOf(Store.settings()[pictureKey()]);
    openRows(T('Picture'), PICTURES.map(function (p, i) { return { name: p.name, more: p.more, pick: function () { Store.setSetting(pictureKey(), p.id); placeVideo(); openPicture(back); panel.idx = i; renderPanel(); } }; }), now, back, now);
  }

  function openAudio(back) {
    var list = tracks('audio'), now = list.map(function (t) { return !!t.enabled; }).indexOf(true);
    openRows(T('Audio'), list.map(function (t, i) { return { name: trackName(t, i), pick: function () {
      useAudio(list, i);
      if (langCode(t.language)) Store.setSetting('audioLang', langCode(t.language));       // the same language for the next episodes
      leavePanel();
    } }; }), Math.max(0, now), back, now);
  }
  function useAudio(list, i) { list.forEach(function (t, k) { if (k !== i) t.enabled = false; }); list[i].enabled = true; }
  function chooseAudio() {
    var want = Store.settings().audioLang, list = tracks('audio'), at = list.map(function (t) { return langCode(t.language); }).indexOf(want);
    if (want && list.length > 1 && at >= 0 && !list[at].enabled) useAudio(list, at);
  }

  function openStyle(idx, back) {
    var set = Store.settings();
    styling = true;
    openRows(T('Subtitle style'), STYLE.map(function (x, i) {
      return { name: x.name, more: nameIn(x.list, set[x.key]), pick: function () {
        var at = x.list.map(function (v) { return v[0]; }).indexOf(set[x.key]);
        Store.setSetting(x.key, x.list[(at + 1) % x.list.length][0]);
        openStyle(i, back);
      } };
    }), idx, back);
    panel.hint = function () { return [h('b', { text: 'OK' }), T('Change')]; };
    renderPanel(); drawSubtitle();
  }

  /* ---- sleep timer ---- */
  function sleepText() { return !sleepAt ? T('Off') : sleepAt === 'end' ? T('After this video') : T('Stops at {0}', u.fmtClock(new Date(sleepAt))); }
  function openSleep(back) {
    var rows = [{ name: T('Off'), v: 0 }].concat([15, 30, 45, 60, 90, 120].map(function (m) { return { name: T('In {0} minutes', m), v: m }; }));
    if (o.kind !== 'live') rows.splice(1, 0, { name: T('After this video'), v: 'end' });
    rows.forEach(function (r) { r.pick = function () { sleepAt = r.v === 'end' ? 'end' : r.v ? Date.now() + r.v * 60000 : 0; u.toast(T('Sleep timer') + ': ' + sleepText(), 2500); leavePanel(); }; });
    openRows(T('Sleep timer'), rows, sleepAt === 'end' ? 1 : 0, back, sleepAt === 'end' ? 1 : sleepAt ? -1 : 0);
  }
  /** One minute before the end: whoever is awake can go on. */
  function askSleep() {
    closePanel(); hideOsd(); closeTune();
    openCard({ sleep: true, title: T('Are you still watching?'), text: T('The sleep timer stops playback in a moment.'), seconds: Math.max(15, Math.round((sleepAt - Date.now()) / 1000)), idx: 1, buttons: [
      { label: T('Stop now'), action: function () { stopForSleep(false); } },
      { label: T('Keep watching'), action: function () { sleepAt = 0; u.toast(T('The sleep timer is off'), 2000); showOsd(); } }] });
  }
  function stopForSleep(seenAll) { sleepAt = 0; if (o.past) o = o.past; Player.close(seenAll); }

  /* ---- details, and what the PC knows about the file ---- */
  function readTracks(entry) {
    var mine = st;
    IPTV.PC.tracks(entry.id).then(function (t) { mine.tracks = t; if (mine === st && o && st.started) warnAboutSound(); }, function () { /* older Ellie for PC */ });
  }
  function formats(type) {
    return (st.tracks || []).filter(function (t) { return type ? t.type === type : t.type !== 'text'; }).map(function (t) { var l = t.type === 'audio' ? IPTV.Subs.langName(langCode(t.lang)) : ''; return t.format + (l && type ? ' (' + l + ')' : ''); }).join(T(', '));
  }
  var HARD_SOUND = /^(DTS|Dolby TrueHD|Opus|FLAC|Vorbis|ALAC)/;     // not in LG's list for every model
  function warnAboutSound() {
    var a = (st.tracks || []).filter(function (t) { return t.type === 'audio'; });
    if (st.warned || !a.length || !a.every(function (t) { return HARD_SOUND.test(t.format); })) return;
    st.warned = true;
    u.toast(T('This video has {0} sound, which many LG TVs cannot play. If you hear nothing, use a version with AAC or Dolby Digital sound.', a[0].format), 9000);
  }
  function openDetails(back) {
    function list() {
      var e = current(), b = 0, d = [], t = video.currentTime;
      function add(k, v) { if (v) d.push({ name: k, more: v }); }
      for (var i = 0; i < video.buffered.length; i++) if (video.buffered.start(i) <= t + 0.5 && video.buffered.end(i) > t) b = video.buffered.end(i) - t;
      add(T('Name'), e.title || e.name);
      add(T('Resolution'), video.videoWidth ? video.videoWidth + ' × ' + video.videoHeight : '');
      add(T('Picture format'), formats('video')); add(T('Sound format'), formats('audio'));
      add(T('File'), o.kind === 'live' ? '' : [String(e.ext || '').toUpperCase(), e.size ? (e.size < 1073741824 ? Math.max(1, Math.round(e.size / 1048576)) + ' MB' : (e.size / 1073741824).toFixed(1) + ' GB') : ''].filter(Boolean).join(T(', ')));
      add(T('Length'), isFinite(video.duration) && video.duration ? u.fmtTime(video.duration) : '');
      add(T('Loaded ahead'), T('{0} seconds', Math.round(b)));
      return d;
    }
    var rows = list();
    openRows(T('Video details'), rows, 0, back);
    panel.live1s = true;
    var draw = panel.row; panel.row = function (i) { var now = list(); if (now.length === rows.length) rows[i].more = now[i].more; return draw(i); };
  }

  /* ---- programs the provider kept ---- */
  function whenWas(p) {
    var a = new Date(p.start), day = Math.round((new Date().setHours(0, 0, 0, 0) - new Date(p.start).setHours(0, 0, 0, 0)) / 86400000);
    return (day === 0 ? T('Today') : day === 1 ? T('Yesterday') : u.fmtDate(a)) + ' ' + u.fmtClock(a);
  }
  function openPast(back) {
    var ch = current(), mine = o;
    function message(name, more, pick) { openRows(T('Past programs'), [{ name: name, more: more, pick: pick }], 0, back); return panel; }
    var wait = message(T('Loading…'));
    o.source.archive(ch).then(function (list) {
      if (o !== mine || panel !== wait) return;
      if (!list.length) { message(T('Nothing to watch'), T('Your provider has no past programs for this channel right now.'), back); return; }
      openRows(T('Past programs'), list.map(function (p) { return { name: p.title || T('Program'), more: whenWas(p) + ' – ' + u.fmtClock(p.end), pick: function () { playPast(p); } }; }), 0, back);
    }, function (e) { if (o === mine && panel === wait) message(T('Try again'), u.errText(e), function () { openPast(back); }); });
  }
  function playPast(p) {
    closePanel();
    o = { kind: 'vod', past: o, list: [p], index: 0, source: o.source, profileId: o.profileId };
    load(0);
  }

  /* ---------------- subtitle files ----------------
     Drawn by us and not by the video element, so they look the same on every TV. */
  function loadSubtitles(entry) {
    clearInterval(subs.timer);
    subs = noSubs(); drawSubtitle(); closeTune();
    if (o.kind === 'live' || o.past) return;
    var mine = subs;
    subs.key = resumeKey();
    Promise.all([o.source.subtitles ? o.source.subtitles(entry) : [], IPTV.Subs.saved(o.profileId, subs.key)]).then(function (r) {
      if (mine !== subs) return;
      subs.rec = r[1] || subs.rec;
      subs.files = r[0]; subs.list = r[0].concat(subs.rec.subs);
      if (!subs.list.length) return;
      var want = Store.settings(), i = r[0].length ? 0 : -1;
      r[0].forEach(function (s, k) { if (want.subsLang && s.label === want.subsLang) i = k; });
      subs.list.forEach(function (s, k) { if (s.id === subs.rec.pick) i = k; });
      if (!want.subsOff) useSubtitle(i);
      if (osdVisible()) renderOsd();
    });
  }
  function useSubtitle(i) {
    var mine = subs, s = subs.list[i];
    clearInterval(subs.timer);
    subs.on = i; subs.cues = []; drawSubtitle();
    if (!s) return;
    subs.shift = subs.rec.shift[s.id] || 0;
    tracks('text').forEach(function (t) { t.mode = 'disabled'; });
    (s.online ? Promise.resolve(s.text) : o.source.subtitleText(s)).then(function (t) {
      if (mine !== subs || subs.on !== i) return;
      subs.cues = parseVtt(t);
      clearInterval(subs.timer);
      subs.timer = setInterval(drawSubtitle, 200);
    }, function () { u.toast(T('The subtitle file could not be read')); });
  }
  function keepSubtitles() { IPTV.Subs.save(o.profileId, subs.key, subs.rec); }
  function seconds(t) { return t.split(':').reduce(function (a, x) { return a * 60 + parseFloat(x); }, 0); }
  function parseVtt(text) {
    var cues = [];
    text.split(/\n\s*\n/).forEach(function (block) {
      var lines = block.split('\n'), at = -1;
      lines.some(function (l, i) { if (l.indexOf('-->') > 0) { at = i; return true; } return false; });
      var m = at >= 0 && /([\d:.]+)\s*-->\s*([\d:.]+)/.exec(lines[at]);
      if (!m) return;
      var txt = lines.slice(at + 1).join('\n').replace(/<[^>]*>|\{\\[^}]*\}/g, '').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').trim();
      if (txt) cues.push({ from: seconds(m[1]), to: seconds(m[2]), text: txt });
    });
    return cues;
  }
  function drawSubtitle() {
    var t = video.currentTime - subs.shift, text = subs.cues.filter(function (c) { return t >= c.from && t < c.to; }).map(function (c) { return c.text; }).join('\n');
    if (!text && styling) text = T('This is how subtitles look');
    var s = Store.settings(), cls = 'size-' + s.subsSize + ' color-' + s.subsColor + ' back-' + s.subsBack + ' place-' + s.subsPlace + (osdVisible() ? ' up' : '') + (panel ? ' beside' : '') + (!text || card || (previewing && osdVisible()) ? ' hidden' : '');
    if (subsEl.textContent !== text) { subsEl.innerHTML = ''; subsEl.appendChild(h('span', { text: text })); }
    if (subsEl.className !== cls) subsEl.className = cls;
  }
  /** Off, subtitles inside the video, files of the PC, saved online ones, then what else can be done. */
  function openSubtitles(back) {
    var inside = tracks('text'), rows = [{ name: T('Off'), pick: function () { Store.setSetting('subsOff', true); inside.forEach(function (t) { t.mode = 'disabled'; }); useSubtitle(-1); } }], now = 0;
    inside.forEach(function (t, i) {
      if (t.mode === 'showing') now = rows.length;
      rows.push({ name: trackName(t, i), pick: function () { useSubtitle(-1); inside.forEach(function (x) { x.mode = x === t ? 'showing' : 'disabled'; }); } });
    });
    subs.list.forEach(function (s, i) {
      if (i === subs.on) now = rows.length;
      rows.push({ name: s.online ? IPTV.Subs.langName(s.lang) : s.label, more: s.online ? s.release : '', pick: function () {
        Store.setSetting('subsOff', false);
        if (!s.online) Store.setSetting('subsLang', s.label);
        if (s.online || subs.rec.subs.length) { subs.rec.pick = s.id; keepSubtitles(); }
        useSubtitle(i);
      } });
    });
    if (IPTV.Subs.available()) rows.push({ name: T('Search online…'), icon: 'search', stay: true, pick: function () { searchOnline(); } });
    if (subs.on >= 0) rows.push({ name: T('Adjust timing…'), icon: 'clock', stay: true, pick: openTune });
    openPanel({ title: T('Subtitles'), cls: 'subtitle-list menu', back: typeof back === 'function' ? back : null, count: rows.length, idx: now, now: now, nowLabel: T('On'),
      row: function (i) { var r = rows[i]; return [r.icon ? u.icon(r.icon, 28) : null, h('div.n', null, [r.name, r.more ? h('div.release', { dir: 'ltr', text: r.more }) : null])]; },
      pick: function (i) { rows[i].pick(); if (!rows[i].stay) showOsd(); } });
  }

  /* ---------------- online subtitles ---------------- */
  function whatPlays() {
    var e = current(), ep = o.kind === 'episode', src = o.source, item = ep ? o.series : e, v = { name: e.title || e.name };
    if (ep && item) { v.series = item.title || item.name; v.season = e.season; v.episode = e.num; }
    if (o.kind === 'pc') { v.name = e.name; v.hashUrl = src.streamUrl(e); }
    else if (item && (ep ? src.seriesInfo : src.vodInfo)) v.tmdb = ep ? src.seriesInfo(item).then(function (d) { return d.info.tmdb; }) : src.vodInfo(item).then(function (d) { return d.tmdb; });
    return v;
  }
  /* One panel from searching to choosing. s: {text, name, results, busy, again, error, adding, failed, why} */
  function searchOnline(text) {
    var mine = subs, s = { text: text, name: text || '', results: [], busy: true };
    subs.what = subs.what || whatPlays();
    IPTV.Subs.onRetry = function () { s.again = true; redraw(s); };
    showSearch(s);
    IPTV.Subs.search(subs.what, text).then(function (r) { s.name = r.name; s.results = r.results; }, function (e) { s.error = u.errText(e); }).then(function () {
      s.busy = s.again = false;
      if (mine === subs && panel && panel.search === s) showSearch(s);
    });
  }
  function redraw(s) { if (panel && panel.search === s) renderPanel(); }
  function showSearch(s, idx) {
    var before = panel && panel.search === s ? panel.idx : 0, langs = IPTV.Subs.languages().filter(function (l) { return l.id === Store.settings().subsFind; })[0];
    var rows = [
      { name: T('Language'), more: langs ? langs.name : '', icon: 'globe', pick: function () { chooseLanguage(s); } },
      { name: T('Search for another name'), more: s.name, icon: 'search', pick: function () { closePanel(); askName(s.name); } }];
    if (s.busy) rows.push({ busy: true, pick: function () {} });
    else if (s.error) rows.push({ name: T('Try again'), icon: 'rewind', pick: function () { searchOnline(s.text); } });
    s.results.forEach(function (x) { rows.push({ sub: x, pick: function () { getSubtitle(s, x); } }); });
    openPanel({ title: T('Online subtitles'), cls: 'subtitle-list', search: s, stay: true, rows: 8, count: rows.length, now: -1,
      idx: idx !== undefined ? idx : before || (s.busy || rows.length < 3 ? 0 : 2), back: openSubtitles,
      row: function (i) {
        var r = rows[i], x = r.sub;
        if (r.busy) return [h('div.wait'), h('div.n', { text: s.again ? T('No answer. Trying once more…') : T('Searching…') })];
        if (!x) return [u.icon(r.icon, 28), h('div.n', null, [r.name, r.more ? h('div.release', { dir: 'auto', text: r.more }) : null])];
        return [h('div.n', null, [IPTV.Subs.langName(x.lang) + (x.ai ? T(', ') + T('translated by a computer') : ''), h('div.release', { dir: 'ltr', text: x.release || x.title })]),
          s.adding === x ? h('div.wait') : s.failed === x ? h('div.state.bad', { text: T('Failed') }) : savedSub(x) ? h('div.state', { text: T('On this TV') }) : x.exact ? h('div.state.exact', { text: T('Made for this file') }) : null];
      },
      hint: function () {
        // decided at every drawing, because adding changes it without a new panel
        return [s.adding ? s.again ? T('No answer. Trying once more…') : T('Adding the subtitle…') : T('Subtitles provided by OpenSubtitles.com')];
      },
      pick: function (i) { rows[i].pick(); } });
    alertFor(s);
  }
  function alertFor(s) {
    if (!panel || panel.search !== s) return;
    panel.alert = s.error ? [T('The search did not work'), s.error] : s.failed ? [T('This subtitle could not be added'), s.why + ' ' + T('Press OK to try again, or choose another one.')]
      : !s.busy && !s.results.length ? [T('Nothing found'), T('Try the original English name, or another language.')] : null;
    renderPanel();
  }
  function chooseLanguage(s) {
    var list = IPTV.Subs.languages(), now = 0;
    list.forEach(function (l, i) { if (l.id === Store.settings().subsFind) now = i; });
    openPanel({ title: T('Subtitle language'), count: list.length, idx: now, now: now, nowLabel: T('On'), stay: true, back: function () { showSearch(s, 0); },
      row: function (i) { return [h('div.n', { text: list[i].name })]; },
      pick: function (i) { if (i === now) { showSearch(s, 0); return; } Store.setSetting('subsFind', list[i].id); searchOnline(s.text); } });
  }
  function savedSub(x) { return subs.rec.subs.filter(function (k) { return k.id === 'os' + x.id; })[0]; }
  /** Stops the video while the user types; the function it returns lets it go on. */
  function hold() {
    var mine = o, was = !st.userPaused;
    st.userPaused = true; video.pause();
    return function () { if (o === mine && was) { st.userPaused = false; play(); } };
  }
  function askName(name) {
    var go = hold(), input = h('input.focusable', { type: 'text', autocomplete: 'off', spellcheck: 'false', dir: 'auto' });
    input.value = name || '';
    function cancel() { go(); showOsd(); }
    IPTV.App.dialog({ title: T('Search for another name'), text: o.kind === 'episode' ? T('Season {0}, episode {1}', current().season, current().num) : T('For an episode add its number, for example: Name S01E02'), input: input, onCancel: cancel,
      buttons: [{ label: T('Search'), action: function () { go(); var v = input.value.trim(); if (v) searchOnline(v); else showOsd(); } }, { label: T('Cancel'), action: cancel }] });
  }
  /** The list stays open until the subtitle is really there; a failure is shown next to it. */
  function getSubtitle(s, x) {
    var mine = subs, have = savedSub(x);
    if (s.adding) return;
    if (have) { addSubtitle(s, have); return; }
    s.adding = x; s.failed = null; s.again = false;
    IPTV.Subs.onRetry = function () { s.again = true; redraw(s); };
    alertFor(s);
    IPTV.Subs.download(x).then(function (got) {
      if (!parseVtt(got.text).length) { var e = new Error(); e.userMessage = T('This subtitle file is damaged.'); throw e; }
      return got;
    }).then(function (got) {
      s.adding = null; s.again = false;
      if (mine === subs && o) addSubtitle(s, got);
    }, function (e) {
      s.adding = null; s.again = false;
      if (mine !== subs || !o) return;
      if (e.code === 'signin' && panel && panel.search === s) {
        var go = hold();
        renderPanel();
        IPTV.Subs.signIn(u.errText(e) + ' ' + T('With a free account of opensubtitles.com you get 20 a day.'), function (ok) { go(); if (ok && mine === subs) getSubtitle(s, x); });
        return;
      }
      s.failed = x; s.why = u.errText(e);
      if (panel && panel.search === s) alertFor(s); else u.toast(T('This subtitle could not be added') + ': ' + s.why, 6000);
    });
  }
  function addSubtitle(s, got) {
    subs.rec.subs = [got].concat(subs.rec.subs.filter(function (k) { return k.id !== got.id; })).slice(0, 5);
    subs.rec.pick = got.id; keepSubtitles();
    subs.list = (subs.files || []).concat(subs.rec.subs);
    Store.setSetting('subsOff', false);
    useSubtitle(subs.list.indexOf(got));
    if (panel && panel.search === s) closePanel();
    // Say what to expect: often nobody is speaking at this moment.
    var cues = parseVtt(got.text), last = cues[cues.length - 1].to, dur = video.duration, t = video.currentTime - subs.shift;
    var next = cues.filter(function (c) { return c.to > t; })[0], other = isFinite(dur) && dur > 0 && (last > dur + 120 || dur > 1200 && last < dur * 0.6);
    u.toast(other ? T('Subtitle added, but it looks made for another version of this video. If it does not fit, choose another one.')
      : next && next.from > t + 3 ? T('Subtitle added. The next line comes at {0}.', u.fmtTime(next.from + subs.shift)) : T('Subtitle added'), other ? 7000 : 4000);
    showOsd();
  }

  /* ---------------- timing of the subtitles ---------------- */
  function openTune() { u.toast('', 1); tune = true; hideOsd(); renderTune(); }
  function closeTune() {
    if (!tune) return;
    tune = false; tuneEl.classList.add('hidden'); tuneEl.innerHTML = '';
  }
  function renderTune() {
    var s = subs.shift;
    tuneEl.innerHTML = '';
    [h('div.btn', { 'data-tune': '-0.5', text: '◀ ' + T('Earlier') }), h('div.value', null, [h('b', { dir: 'ltr', text: (s > 0 ? '+' : s < 0 ? '−' : '') + Math.abs(s).toFixed(1) }), h('span', { text: T('seconds') })]),
      h('div.btn', { 'data-tune': '0.5', text: T('Later') + ' ▶' }), h('div.btn.done', { 'data-tune': '0', text: T('OK: done') })].forEach(function (x) { tuneEl.appendChild(x); });
    tuneEl.classList.remove('hidden');
  }
  function shiftBy(d) {
    if (!d) { closeTune(); showOsd(); return; }
    subs.shift = Math.round((subs.shift + d) * 10) / 10;
    var id = subs.list[subs.on].id;
    if (subs.shift) subs.rec.shift[id] = subs.shift; else delete subs.rec.shift[id];
    if (!subs.rec.pick) subs.rec.pick = id;
    keepSubtitles(); drawSubtitle(); renderTune();
  }
  function tuneKey(code) {
    if (code === KEY.LEFT || code === KEY.RIGHT) shiftBy(code === KEY.LEFT ? -0.5 : 0.5);
    else if (code === KEY.ENTER || code === KEY.BACK || code === KEY.ESC) shiftBy(0);
    else return code === KEY.UP || code === KEY.DOWN;
    return true;
  }

  /* ---------------- OSD (info bar) ---------------- */
  function osdVisible() { return !osdEl.classList.contains('hidden'); }
  function showOsd() {
    if (panel || (card && !zapTimer)) return;
    renderOsd();
    osdEl.classList.remove('hidden');
    keepOsd();
  }
  function keepOsd() {
    clearTimeout(osdTimer);
    osdTimer = setTimeout(function () {
      if (!o) return;
      if (st.userPaused || !st.started || pendingSeek !== null) keepOsd(); else hideOsd();
    }, button || jump ? 8000 : 5000);
  }
  /** BACK first hides the bar, whatever is going on in it; without the bar it leaves. */
  function backKey() {
    if (!osdVisible()) { Player.close(); return; }
    hideOsd(); drawSubtitle(); quietUntil = Date.now() + 2000;
  }
  function hideOsd() { osdEl.classList.add('hidden'); button = null; jump = null; hoverAt = null; previewing = false; }

  function control(name, icon, size, main) {
    return h('div.ctl' + (main ? '.main' : '') + (button === name ? '.focused' : ''), { 'data-act': name }, [u.icon(icon, size)]);
  }
  function pill(name, label, icon, filled) {
    return h('div.btn' + (button === name ? '.focused' : ''), { 'data-act': name }, [icon ? u.icon(icon, 26, filled) : null, label]);
  }

  function renderOsd() {
    var entry = current();
    osdEl.innerHTML = '';
    osdEl.appendChild(h('div.osd-back', { 'data-act': 'back' }, [u.icon('back', 34), T('Back')]));
    osdEl.appendChild(h('div.clock.osd-clock', { text: u.fmtClock(new Date()) }));
    var box = h('div.osd-bottom');
    osdEl.appendChild(box);
    if (o.kind === 'live') {
      var g = u.splitEpg(o.epg), info = h('div.info', null, [
        h('div.title', null, [entry.num ? h('span.num', { text: String(entry.num) }) : null, h('bdi', { text: entry.name })])
      ]);
      if (g.now) info.appendChild(h('div.now', null, [h('div.t', { text: g.now.title }),
        h('div.track', null, [h('div', { style: { width: g.pct + '%' } })]), h('span', { text: T('until {0}', u.fmtClock(g.now.end)) })]));
      if (g.next[0]) info.appendChild(h('div.sub', { text: T('Next at {0}: {1}', u.fmtClock(g.next[0].start), g.next[0].title) }));
      if (o.epg && !g.now && !g.next.length) info.appendChild(h('div.sub', { text: T('No TV guide for this channel') }));
      box.appendChild(h('div.ch', null, [u.channelLogo(entry), info]));
      var fav = Store.isFav(o.profileId, entry);
      box.appendChild(h('div.live-bar', null, [
        pill('channels', T('Channels'), 'list'), pill('fav', fav ? T('In favorites') : T('Favorite'), 'star', fav), pill('options', T('Options'), 'options'),
        h('div.hints', null, [h('b', { text: 'OK' }), T('Channel list'), h('b.gap', { text: T('Up / Down') }), T('Change channel'), h('b.gap', { text: T('Left') }), T('Recent'), h('b.gap', { text: T('Right') }), T('Options')])
      ]));
      return;
    }
    var ep = o.kind === 'episode', many = hasList(), right = [], p = o.past && entry;
    box.appendChild(h('div.title', { dir: 'auto', text: ep && o.series ? o.series.name : entry.title || entry.name }));
    box.appendChild(h('div.sub', null, [
      h('span', { text: ep ? T('Season {0}, episode {1}', entry.season, entry.num) + (entry.title ? ': ' + entry.title : '') : p ? p.ch.name + ' · ' + whenWas(p) : o.kind === 'pc' ? T('On {0}', (IPTV.PC.link() || {}).name || T('your PC')) : '' }),
      h('span', { id: 'osd-ends' })]));
    box.appendChild(h('div.timeline', null, [h('span', { id: 'osd-pos' }),
      h('div.progress' + (button || jump ? '' : '.focused'), null, [h('div.fill', { id: 'osd-fill' }), h('div.mark.hidden', { id: 'osd-mark' }), h('div.knob', { id: 'osd-knob' }), h('div.bubble.hidden', { id: 'osd-bubble' })]), h('span', { id: 'osd-dur' })]));
    if (jump) { box.appendChild(jumpStrip()); renderProgress(); placeJump(); return; }
    if (many) right.push(pill('episodes', ep ? T('Episodes') : T('Videos'), 'list'));
    if (subs.list.length || tracks('text').length || (IPTV.Subs.available() && !o.past)) right.push(pill('subtitles', T('Subtitles')));
    right.push(pill('options', T('Options'), 'options'));
    box.appendChild(h('div.controls', null, [
      h('div.side', null, [pill('restart', T('From start'), 'rewind'), isFinite(video.duration) && video.duration > 120 ? pill('jump', T('Go to'), 'clock') : null]),
      many ? control('prev', 'prev', 36) : null,
      control('rewind', 'back10', 44),
      control('toggle', st.userPaused ? 'play' : 'pause', 48, true),
      control('forward', 'fwd10', 44),
      many ? control('next', 'next', 36) : null,
      h('div.side.right', null, right)
    ]));
    if (many && o.index === 0) osdEl.querySelector('[data-act=prev]').classList.add('off');
    if (many && o.index === o.list.length - 1) osdEl.querySelector('[data-act=next]').classList.add('off');
    renderProgress();
  }

  function renderProgress() {
    var fill = document.getElementById('osd-fill');
    if (!fill) return;
    var dur = video.duration, ok = isFinite(dur) && dur > 0;
    var pos = pendingSeek !== null ? pendingSeek : (video.readyState ? video.currentTime : st.startPos);
    var pct = (ok ? Math.min(100, pos / dur * 100) : 0) + '%';
    fill.style.width = pct;
    document.getElementById('osd-knob').style.left = pct;
    if (jump) bubble(canShoot() ? jump.stops[jump.idx] : null);
    else if (pendingSeek !== null) bubble(pos, st.seekFrom); else bubble(hoverAt);
    document.getElementById('osd-pos').textContent = u.fmtTime(pos);
    document.getElementById('osd-dur').textContent = ok ? u.fmtTime(dur) : '';
    document.getElementById('osd-ends').textContent = ok ? T('Ends at {0}', u.fmtClock(new Date(Date.now() + (dur - pos) * 1000))) : '';
  }

  /** Large time above the timeline while seeking or pointing. */
  function bubble(t, from) {
    var b = document.getElementById('osd-bubble');
    if (!b) return;
    b.classList.toggle('hidden', t === null);
    if (t === null) { if (previewing) { previewing = false; drawSubtitle(); } return; }
    var d = from === undefined ? 0 : Math.round(t - from);
    b.style.left = Math.max(5, Math.min(95, t / video.duration * 100)) + '%';
    b.textContent = u.fmtTime(t);
    if (d) b.appendChild(h('span', { text: (d > 0 ? '+' : '−') + u.fmtTime(Math.abs(d)) }));
    var pic = shoot(t);
    b.classList.toggle('with-pic', !!pic);
    if (previewing !== !!pic) { previewing = !!pic; drawSubtitle(); }
    if (pic) b.insertBefore(h('div.still', { style: { backgroundImage: 'url("' + pic + '")' } }), b.firstChild);
  }
  /** Pictures of PC videos, one request at a time; while the next one loads the last one stays. */
  function canShoot() { return o.kind === 'pc' && !(shot.id === current().id && shot.bad > 1) && !!IPTV.PC.frame(current().id, 0); }
  function shoot(t) {
    if (!canShoot()) return '';
    if (shot.id !== current().id) shot = { id: current().id, url: '', at: -1, want: -1, busy: false, bad: 0 };
    shot.want = Math.round(t / 10) * 10;
    if (!shot.busy && shot.want !== shot.at) loadShot(shot);
    return shot.url;
  }
  function loadShot(s) {
    var img = new Image(), at = s.want, url = IPTV.PC.frame(s.id, at);
    s.busy = true;
    function done(ok) {
      s.busy = false; s.at = at;
      if (ok) { s.url = url; s.bad = 0; } else s.bad++;
      if (!o || s !== shot || !osdVisible()) return;
      if (s.want !== at && s.bad < 2) loadShot(s);
      if (hoverAt !== null || pendingSeek !== null || jump) renderProgress();
    }
    img.onload = function () { done(true); }; img.onerror = function () { done(false); };
    img.src = url;
  }

  /* ---------------- "Go to": a stop every few minutes ---------------- */
  var STOP_W = 172;
  function openJump() {
    var dur = video.duration;
    if (!isFinite(dur) || dur < 120) { showOsd(); return; }
    var step = dur < 1200 ? 60 : dur < 2700 ? 120 : dur > 14400 ? 600 : 300, stops = [], idx = 0;
    for (var t = 0; t < dur - 20; t += step) { stops.push(t); if (t <= video.currentTime) idx = stops.length - 1; }
    button = null; jump = { stops: stops, idx: idx };
    showOsd();
  }
  function jumpStrip() {
    var now = video.currentTime, at = -1;
    jump.stops.forEach(function (t, i) { if (t <= now) at = i; });
    return h('div.jump', null, [
      h('div.jump-in', { id: 'osd-jump' }, jump.stops.map(function (t, i) { return h('div.stop' + (i === at ? '.here' : ''), { 'data-jump': String(i), text: t ? u.fmtTime(t) : T('Start') }); })),
      h('div.hints', null, [h('b', { text: 'OK' }), T('Go to this time'), h('b.gap', { text: T('0 to 9') }), T('Jump to 0% to 90%')])]);
  }
  function placeJump() {
    var strip = document.getElementById('osd-jump'), mark = document.getElementById('osd-mark');
    if (!strip) return;
    var shown = 10, first = Math.max(0, Math.min(jump.stops.length - shown, jump.idx - 4));
    strip.style.transform = 'translate3d(' + -first * STOP_W + 'px,0,0)';
    for (var i = 0; i < jump.stops.length; i++) strip.children[i].classList.toggle('focused', i === jump.idx);
    mark.classList.remove('hidden');
    mark.style.left = jump.stops[jump.idx] / video.duration * 100 + '%';
    renderProgress();
    keepOsd();
  }
  function pickJump() { var t = jump.stops[jump.idx]; jump = null; seekTo(t, 0); }
  function jumpKey(code) {
    if (code === KEY.LEFT || code === KEY.RIGHT) { jump.idx = Math.max(0, Math.min(jump.stops.length - 1, jump.idx + (code === KEY.LEFT ? -1 : 1))); placeJump(); return true; }
    if (code === KEY.ENTER) { pickJump(); return true; }
    if (code === KEY.UP || code === KEY.DOWN) { jump = null; showOsd(); return true; }
    if (code === KEY.BACK || code === KEY.ESC) { backKey(); return true; }
    jump = null;
    return false;
  }

  function loadEpg(entry) {
    o.epg = null;
    var me = o;
    o.source.shortEpg(entry).then(function (list) {
      if (o !== me || current() !== entry) return;
      o.epg = list;
      if (osdVisible()) renderOsd();
    });
  }

  /* ---------------- resume points ---------------- */
  function resumeKey() {
    var e = current();
    return o.kind === 'episode' ? 'ep:' + e.id : 'vod:' + e.id;
  }

  function saveResume() {
    if (!o || o.kind === 'live' || o.past) return;
    var pos = video.currentTime || st.lastPos, dur = video.duration;
    if (!isFinite(dur) || dur <= 0 || pos < 30) return;
    if (pos / dur > 0.95) { finished(); return; }
    var r = record(current(), pos, dur);
    Store.setResume(o.profileId, r.key, r);
    Store.addHistory(o.profileId, r.item, r.ep);
  }
  function record(e, pos, dur) {
    var ep = o.kind === 'episode';
    return { key: (ep ? 'ep:' : 'vod:') + e.id, pos: pos, dur: dur, ts: Date.now(), kind: o.kind, item: Store.slim(ep ? o.series : e),
      ep: ep ? { id: e.id, num: e.num, season: e.season, title: e.title, ext: e.ext, url: e.url } : null };
  }
  /** Watched to the end: remember that, and make the next episode the one to continue with. */
  function finished() {
    if (o.past) return;
    var r = record(current(), 0, 0);
    Store.setResume(o.profileId, r.key, null);
    Store.setWatched(o.profileId, r.key, true);
    Store.addHistory(o.profileId, r.item, r.ep);
    var next = o.kind === 'episode' && (o.list[o.index + 1] || o.after);
    if (!next) return;
    var n = record(next, 0, 0), had = Store.getResume(o.profileId, n.key);
    if (had) { n.pos = had.pos; n.dur = had.dur; }
    Store.setResume(o.profileId, n.key, n);
  }

  /* ---------------- controls ---------------- */

  /** Left/right: 10 seconds a press; holding the key jumps further each time. */
  function seekBy(delta) {
    if (!isFinite(video.duration)) return;
    if (pendingSeek === null) { pendingSeek = st.seekFrom = video.currentTime; seekPresses = 0; }
    seekPresses++;
    var boost = Math.abs(delta) > 10 ? 1 : seekPresses > 20 ? 12 : seekPresses > 12 ? 6 : seekPresses > 6 ? 3 : 1;
    seekTo(pendingSeek + delta * boost, 600);
    var hit = osdEl.querySelector('.hit');
    if (hit) hit.classList.remove('hit');
    hit = osdEl.querySelector('[data-act=' + (delta < 0 ? 'rewind' : 'forward') + ']');
    if (hit) hit.classList.add('hit');
  }
  function seekTo(t, wait) {
    if (pendingSeek === null) st.seekFrom = video.currentTime;
    pendingSeek = Math.max(0, Math.min(video.duration - 2, t));
    st.startPos = pendingSeek;       // if the connection drops now, continue at the new place
    // Holding the key repeats 30 times a second: only move the timeline then.
    if (osdVisible() && document.getElementById('osd-fill') && !document.getElementById('osd-jump')) { renderProgress(); keepOsd(); } else showOsd();
    clearTimeout(seekTimer);
    seekTimer = setTimeout(function () {
      if (!o) return;
      try { video.currentTime = pendingSeek; } catch (e) {}
      pendingSeek = null;
      if (osdVisible()) showOsd();       // not when BACK hid the bar meanwhile
    }, wait);
  }

  function togglePause() {
    st.userPaused = !st.userPaused;
    if (st.userPaused) { video.pause(); saveResume(); } else play();
    showOsd();
  }

  function go(i) { saveResume(); o.index = i; load(0); }

  /** Previous/next. Pressing quickly runs through the channels and only opens the one you stop on. */
  function zap(step) {
    var n = o.index + step, len = o.list.length;
    if (o.kind !== 'live') { if (n >= 0 && n < len) go(n); else showOsd(); return; }
    if (len < 2) { showOsd(); return; }
    clearTimeout(zapTimer); clearTimeout(retryTimer); retryTimer = null;
    closeCard(); setStatus('');
    o.index = (n + len) % len; o.epg = null;
    zapTimer = setTimeout(function () { zapTimer = null; if (o) load(0); }, 350);
    showOsd();
  }

  function toggleFav(item) {
    var on = Store.toggleFav(o.profileId, item);
    u.toast(on ? T('Added to favorites') : T('Removed from favorites'), 1500);
    if (panel) renderPanel(); else showOsd();
  }

  function act(name) {
    switch (name) {
      case 'back': Player.close(); break;
      case 'toggle': togglePause(); break;
      case 'rewind': seekBy(-10); break;
      case 'forward': seekBy(10); break;
      case 'restart': seekTo(0, 0); break;
      case 'jump': openJump(); break;
      case 'prev': zap(-1); break;
      case 'next': zap(1); break;
      case 'episodes': openEpisodes(); break;
      case 'channels': openChannels(); break;
      case 'subtitles': openSubtitles(); break;
      case 'options': openOptions(); break;
      case 'fav': toggleFav(current()); break;
    }
  }

  /** Move between the buttons under the timeline. */
  function moveButton(step) {
    var list = Array.prototype.map.call(osdEl.querySelectorAll('.controls [data-act]:not(.off)'), function (b) { return b.getAttribute('data-act'); });
    var i = list.indexOf(button);
    button = list[Math.max(0, Math.min(list.length - 1, i + step))];
    showOsd();
  }

  /** Direct channel number entry on live TV (digits on the remote). */
  function typeDigit(d) {
    if (d === '0' && !numBuffer) { goLast(); return; }
    numBuffer += d;
    u.toast(T('Channel {0}', numBuffer), 1600);
    clearTimeout(numTimer);
    numTimer = setTimeout(function () {
      var target = numBuffer; numBuffer = '';
      if (!o) return;
      for (var i = 0; i < o.list.length; i++) {
        if (String(o.list[i].num) === target) { closePanel(); go(i); return; }
      }
      u.toast(T('Channel {0} not found', target), 2000);
    }, 1500);
  }

  function panelKey(code) {
    switch (code) {
      case KEY.UP: movePanel(-1); break;
      case KEY.DOWN: movePanel(1); break;
      case KEY.CH_UP: movePanel(-panel.rows); break;
      case KEY.CH_DOWN: movePanel(panel.rows); break;
      case KEY.ENTER: pickPanel(); break;
      case KEY.YELLOW: if (panel.live) toggleFav(o.list[panel.idx]); break;
      case KEY.LEFT: case KEY.RIGHT: case KEY.BACK: case KEY.ESC: var back = panel.back; closePanel(); if (back) back(); else if (!card && (code === KEY.LEFT || code === KEY.RIGHT)) showOsd(); break;
      default: return false;
    }
    return true;
  }
  function cardKey(code) {
    if (code === KEY.LEFT || code === KEY.RIGHT) {
      card.idx = Math.max(0, Math.min(card.buttons.length - 1, card.idx + (code === START ? -1 : 1)));
      renderCard(); return true;
    }
    if (code === KEY.ENTER) { pickCard(card.idx); return true; }
    if (code === KEY.BACK || code === KEY.ESC) { if (card.sleep) pickCard(1); else Player.close(!card.error); return true; }
    return !(o.kind === 'live');   // on live TV up/down and numbers still change the channel
  }

  var Player = {
    init: init,
    isOpen: function () { return !!o; },

    open: function (opts) {
      o = opts;
      if (sleepAt === 'end' || sleepAt < Date.now()) sleepAt = 0;      // left over from an earlier video
      o.epg = null; button = null;
      playerEl.classList.remove('hidden'); document.body.classList.add('playing');
      load(opts.startAt || 0);
      clearInterval(saveTimer); clearInterval(tickTimer);
      saveTimer = setInterval(saveResume, 15000);
      tickTimer = setInterval(tick, 1000);
    },

    /** finished: the video was watched to the end, so there is no resume point to save. */
    close: function (finished) {
      if (!o) return;
      if (o.past) { closePanel(); closeCard(); hideOsd(); o = o.past; o.epg = null; load(0); return; }     // from a past program back to the channel
      if (finished !== true) saveResume();
      clearInterval(saveTimer); clearInterval(tickTimer); clearInterval(subs.timer);
      subs = noSubs(); drawSubtitle(); closeTune();
      [osdTimer, seekTimer, zapTimer, retryTimer, numTimer].forEach(clearTimeout);
      zapTimer = retryTimer = null; pendingSeek = null; numBuffer = '';
      stop(); unfreeze(); jump = null; hoverAt = null; shot = {};
      playerEl.classList.add('hidden'); document.body.classList.remove('playing');
      closePanel(); closeCard(); hideOsd(); setStatus(''); spin(false);
      var cb = o.onClose, entry = current();
      o = null;
      if (cb) cb(entry);
    },

    /** Returns true when the key was handled. */
    onKey: function (code) {
      if (!o) return false;
      if (panel && panelKey(code)) return true;
      if (!panel && card && cardKey(code)) return true;
      if (tune && tuneKey(code)) return true;
      if (jump && jumpKey(code)) return true;
      var live = o.kind === 'live';
      switch (code) {
        case KEY.BACK: case KEY.ESC: backKey(); return true;
        case KEY.STOP: Player.close(); return true;
        case KEY.ENTER: if (live) openChannels(); else if (button && osdVisible()) act(button); else togglePause(); return true;
        case KEY.PLAY: if (!live && st.userPaused) togglePause(); return true;
        case KEY.PAUSE: if (!live && !st.userPaused) togglePause(); return true;
        case KEY.PLAYPAUSE: if (!live) togglePause(); return true;
        case KEY.RW: if (!live) seekBy(-60); return true;
        case KEY.FF: if (!live) seekBy(60); return true;
        case KEY.LEFT: case KEY.RIGHT:
          if (live) { if (code === START) openRecent(); else openOptions(); }
          else if (button && osdVisible()) moveButton(code === KEY.LEFT ? -1 : 1);
          else seekBy(code === KEY.LEFT ? -10 : 10);
          return true;
        case KEY.UP: if (live) zap(1); else if (button) { button = null; showOsd(); } else openJump(); return true;
        case KEY.DOWN: if (live) zap(-1); else { button = button || 'toggle'; showOsd(); } return true;
        case KEY.CH_UP: zap(1); return true;
        case KEY.CH_DOWN: zap(-1); return true;
        case KEY.YELLOW: if (live) toggleFav(current()); return true;
      }
      if (code >= 48 && code <= 57) {
        if (live) typeDigit(String(code - 48));
        else if (isFinite(video.duration)) seekTo(video.duration * (code - 48) / 10, 500);    // 5 = the middle
      }
      return true; // swallow everything else while playing
    }
  };

  IPTV.Player = Player;
  IPTV.KEY = KEY;
})();
