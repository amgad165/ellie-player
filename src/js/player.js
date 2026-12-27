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
  var IPTV = window.IPTV, u = IPTV.util, h = u.h, Store = IPTV.Store;

  var KEY = { LEFT: 37, UP: 38, RIGHT: 39, DOWN: 40, ENTER: 13, BACK: 461, ESC: 27, YELLOW: 405,
    PLAY: 415, PAUSE: 19, PLAYPAUSE: 10252, STOP: 413, FF: 417, RW: 412, CH_UP: 33, CH_DOWN: 34 };

  var EPISODE = /s\d{1,2}\s*\.?e\d{1,3}|\bep?(isode)?\.?\s*\d+|\b\d{1,2}x\d{1,3}\b/i;   // file names of a series: offer the next one
  var RETRY_DELAYS = [1, 2, 3, 5, 8, 10];    // seconds between reconnect attempts; the last one repeats
  var GIVE_UP = 300000;                      // a broken connection is repaired for five minutes
  var STALL_START = 25, STALL_PLAYING = 15, STALL_MAX = 60;  // seconds without progress before we reconnect
  var PANEL_ROWS = 10, NEXT_EPISODE_SECONDS = 8;

  var video, freezeEl, playerEl, osdEl, spinner, statusEl, panelEl, cardEl, subsEl;
  var o = null;            // current options
  var osdTimer = null, saveTimer = null, seekTimer = null, numTimer = null, tickTimer = null, zapTimer = null, retryTimer = null;
  var pendingSeek = null;  // target time while the user is pressing left/right
  var seekPresses = 0;
  var numBuffer = '';
  var button = null;       // focused control of the info bar (data-act), or null = the timeline
  var panel = null, card = null;
  var jump = null;         // "Go to" strip: {stops:[seconds], idx}
  var subs = { list: [], on: -1, cues: [], timer: null };   // subtitle files next to a PC video
  // state of the current stream
  var st = {};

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

    video.addEventListener('waiting', function () { spin(true); });
    video.addEventListener('playing', onPlaying);
    video.addEventListener('canplay', function () { spin(false); });
    video.addEventListener('loadedmetadata', function () {
      if (o && o.kind !== 'live' && st.startPos > 0) { try { video.currentTime = st.startPos; } catch (e) {} }
    });
    video.addEventListener('timeupdate', function () { if (o && o.kind !== 'live' && osdVisible()) renderProgress(); });
    video.addEventListener('ended', onEnded);
    video.addEventListener('error', onError);
    window.addEventListener('online', function () { if (o && (st.waitingNet || st.failed)) retryNow(); });

    // Magic Remote: moving the pointer shows the info bar, clicking a control uses it, clicking the picture acts like OK.
    playerEl.addEventListener('mousemove', function (e) {
      if (!o || pendingSeek !== null) return;
      var b = closest(e.target, '[data-i]');
      if (panel) { if (b && panel.idx !== Number(b.getAttribute('data-i'))) { panel.idx = Number(b.getAttribute('data-i')); renderPanel(); } return; }
      if (card) { if (b && card.idx !== Number(b.getAttribute('data-i'))) { card.idx = Number(b.getAttribute('data-i')); renderCard(); } return; }
      if (!osdVisible()) showOsd(); else keepOsd();
      var line = closest(e.target, '.progress');     // the time under the pointer
      if (line && isFinite(video.duration)) { var r = line.getBoundingClientRect(); bubble(video.duration * Math.max(0, Math.min(1, (e.clientX - r.left) / r.width))); } else bubble(null);
    });
    playerEl.addEventListener('wheel', function (e) {
      if (panel) { panel.top += e.deltaY > 0 ? 3 : -3; clampPanel(); panel.idx = Math.max(panel.top, Math.min(panel.top + PANEL_ROWS - 1, panel.idx)); renderPanel(); }
    });
    playerEl.addEventListener('click', function (e) {
      if (!o) return;
      var b = closest(e.target, '[data-i]');
      if (panel) { if (b) { panel.idx = Number(b.getAttribute('data-i')); pickPanel(); } else if (!closest(e.target, '#player-panel')) closePanel(); return; }
      if (card) { if (b) pickCard(Number(b.getAttribute('data-i'))); return; }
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
    resetStream(startAt); unfreeze(); jump = null;
    clearTimeout(retryTimer); retryTimer = null;
    clearTimeout(zapTimer); zapTimer = null;
    clearTimeout(seekTimer); pendingSeek = null;
    closeCard(); setStatus('');
    attach();
    showOsd();
    if (o.kind === 'live') loadEpg(entry);
    loadSubtitles(entry);
  }

  /** Keep the last picture on the screen while the stream is opened again. A TV that does not allow this shows black, as before. */
  function freeze() {
    if (!st.started || o.kind === 'pc' && !video.videoWidth || !video.videoWidth || video.readyState < 2) return;
    try {
      var w = window.innerWidth, hh = window.innerHeight, s = Math.min(w / video.videoWidth, hh / video.videoHeight), vw = video.videoWidth * s, vh = video.videoHeight * s;
      freezeEl.width = w; freezeEl.height = hh;
      freezeEl.getContext('2d').drawImage(video, (w - vw) / 2, (hh - vh) / 2, vw, vh);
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

  function stop() {
    try { video.pause(); } catch (e) {}
    video.removeAttribute('src');
    try { video.load(); } catch (e) {}
  }

  function onPlaying() {
    if (!o || !video.getAttribute('src')) return;
    st.started = true; st.goodSince = Date.now(); st.movedAt = Date.now();
    spin(false); setStatus(''); unfreeze();
    if (osdVisible()) showOsd();
  }

  /* ---------------- keeping the stream alive ---------------- */

  /** Once a second: notice a frozen picture, count down cards, forget old failures when all is well. */
  function tick() {
    if (!o) return;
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
    if (stuck > 6 && st.started) setStatus(navigator.onLine === false ? 'No internet connection' : 'Slow connection. Buffering…');
    // Data still arriving means a slow connection, not a broken one: starting again would only lose what is there.
    var end = 0;
    try { if (video.buffered.length) end = video.buffered.end(video.buffered.length - 1); } catch (e) { /* not ready */ }
    if (end > st.buffer + 0.1) { st.buffer = end; st.bufferAt = Date.now(); }
    var quiet = (Date.now() - Math.max(st.movedAt, st.bufferAt)) / 1000;
    if (quiet > (st.started ? STALL_PLAYING : STALL_START) || stuck > STALL_MAX) recover();
  }

  function onError() {
    if (!o || !video.getAttribute('src') || card) return;
    if (o.kind === 'live' && !st.started && !st.triedAlt) {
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
      spin(true); setStatus('No internet connection. Playback continues when it is back.');
      return;
    }
    if (!st.brokeAt) st.brokeAt = Date.now();
    if (st.started ? Date.now() - st.brokeAt > GIVE_UP : st.attempt >= 2) { fail(); return; }
    var wait = RETRY_DELAYS[Math.min(st.attempt++, RETRY_DELAYS.length - 1)], me = st;
    st.goodSince = 0;
    spin(!st.started);
    setStatus(!st.started ? 'Trying again…' : st.busy ? 'Your subscription is in use on another device. Waiting for it…' : st.attempt < 4 ? 'Reconnecting…'
      : o.kind === 'live' ? 'Still reconnecting. Playback starts again by itself.' : 'Still reconnecting. Your place is saved at ' + u.fmtTime(st.lastPos) + '.');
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
    setStatus(started ? 'Reconnecting…' : '');
    attach();
  }

  /** Give up, find out why, and offer something useful to do. */
  function fail() {
    var live = o.kind === 'live', entry = current(), me = o;
    st.failed = true; st.waitingNet = false;
    stop(); unfreeze(); setStatus(''); closePanel(); hideOsd();
    var buttons = [{ label: 'Try again', action: retryNow }];
    if (live && o.list.length > 1) buttons.push({ label: 'Choose another channel', action: openChannels, keep: true });
    if (hasList() && o.index < o.list.length - 1) buttons.push({ label: o.kind === 'pc' ? 'Next video' : 'Next episode', action: function () { go(o.index + 1); } });
    buttons.push({ label: 'Back', action: function () { Player.close(); } });
    var name = entry.name || entry.title;
    function show(title, text) { if (o === me && current() === entry && st.failed && (!card || card.error)) openCard({ title: title, text: text, buttons: buttons, error: true, idx: card ? card.idx : 0 }); }

    if (navigator.onLine === false) { show('No internet connection', 'Check the network of your TV. Playback starts again when the connection is back.'); return; }
    show(live ? 'This channel is not available' : 'This video cannot be played',
      live ? '“' + name + '” is probably offline. Try again later or choose another channel.'
        : o.source.pc ? 'This TV may not support the format of “' + name + '”, or the file was moved.'
        : 'The file may be missing from your provider, or this TV may not support its format.');
    // The provider's account page tells us more, without opening another stream.
    if (o.source.diagnose) o.source.diagnose().then(function (a) {
      if (a && Number(a.maxConn) > 0 && Number(a.activeConn) >= Number(a.maxConn)) {
        show('Your subscription may be in use', 'It allows ' + a.maxConn + (Number(a.maxConn) === 1 ? ' device' : ' devices') +
          ' at a time. Stop playback on the other device, wait a moment, then try again.');
      }
    }, function (e) { show(!o || !o.source.pc ? 'Your provider reports a problem' : e.code === 'offline' ? 'Your PC cannot be reached' : 'Your PC reports a problem', u.errText(e)); });
  }

  function onEnded() {
    if (!o || card) return;
    // A live channel never really ends, and a movie that ends long before its end was cut off.
    if (o.kind === 'live' || (isFinite(video.duration) && video.currentTime < video.duration - 60)) { recover(); return; }
    finished();
    var next = hasList() ? o.list[o.index + 1] : null;
    if (next && (o.kind === 'episode' || (EPISODE.test(next.name) && EPISODE.test(current().name)))) {
      hideOsd(); closePanel();
      openCard({ title: 'Next episode', text: o.kind === 'pc' ? next.name : 'Episode ' + next.num + (next.title ? ': ' + next.title : ''), seconds: NEXT_EPISODE_SECONDS, buttons: [
        { label: 'Play now', action: function () { go(o.index + 1); } },
        { label: o.kind === 'pc' ? 'Back' : 'Back to the series', action: function () { Player.close(true); } }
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
    hideOsd();
    panel = p;
    panel.top = p.idx - 4;
    clampPanel(); renderPanel();
  }
  function closePanel() { panel = null; panelEl.classList.add('hidden'); panelEl.innerHTML = ''; }
  function clampPanel() { panel.top = Math.max(0, Math.min(panel.count - PANEL_ROWS, panel.top)); }
  function movePanel(step) {
    var n = panel.idx + step;
    if (Math.abs(step) === 1) n = (n + panel.count) % panel.count;   // wrap around at the ends
    panel.idx = Math.max(0, Math.min(panel.count - 1, n));
    if (panel.idx < panel.top + 1) panel.top = panel.idx - 1;
    if (panel.idx > panel.top + PANEL_ROWS - 2) panel.top = panel.idx - PANEL_ROWS + 2;
    clampPanel(); renderPanel();
  }
  function renderPanel() {
    panelEl.innerHTML = '';
    panelEl.classList.remove('hidden');
    panelEl.appendChild(h('div.head', null, [h('h2', { text: panel.title }), panel.count > PANEL_ROWS ? h('span', { text: (panel.idx + 1) + ' of ' + panel.count }) : null]));
    for (var i = panel.top; i < Math.min(panel.count, panel.top + PANEL_ROWS); i++) {
      var row = h('div.row' + (i === panel.idx ? '.focused' : '') + (i === panel.now ? '.now' : ''), { 'data-i': String(i) }, panel.row(i));
      if (i === panel.now) row.appendChild(h('div.dur', { text: panel.nowLabel || 'Playing' }));
      panelEl.appendChild(row);
    }
    if (panel.hint) panelEl.appendChild(h('div.foot', null, panel.hint()));
  }
  function pickPanel() { var p = panel; closePanel(); p.pick(p.idx); }

  function openChannels() {
    openPanel({
      title: 'Channels', count: o.list.length, idx: o.index, now: st.failed ? -1 : o.index, live: true,
      row: function (i) {
        var c = o.list[i];
        return [h('div.num', { text: c.num ? String(c.num) : '' }), u.channelLogo(c), h('div.n', { text: c.name }),
          Store.isFav(o.profileId, c) ? u.icon('star', 24, true) : null];
      },
      hint: function () { return [h('b', { text: 'OK' }), 'Watch', h('span.yellow'), 'Favorite']; },
      pick: function (i) { if (i !== o.index || st.failed) go(i); else showOsd(); }
    });
  }

  /** LEFT on live TV: back to the channels of before. */
  function openRecent() {
    var now = current(), list = Store.history(o.profileId, 'live').map(function (x) { return x.item; }).filter(function (c) { return String(c.id) !== String(now.id); });
    if (!list.length) { showOsd(); return; }
    openPanel({
      title: 'Recent channels', count: list.length, idx: 0, now: -1,
      row: function (i) { return [h('div.num', { text: list[i].num ? String(list[i].num) : '' }), u.channelLogo(list[i]), h('div.n', { text: list[i].name })]; },
      pick: function (i) {
        var at = o.list.findIndex(function (c) { return String(c.id) === String(list[i].id); });
        if (at < 0) { o.list = [now].concat(list); at = i + 1; }     // from another category
        go(at);
      }
    });
  }

  function openEpisodes() {
    openPanel({
      title: o.kind === 'pc' ? 'Videos' : 'Season ' + current().season, count: o.list.length, idx: o.index, now: o.index,
      row: function (i) { return o.kind === 'pc' ? [h('div.n', { text: o.list[i].name })] : [h('div.num', { text: String(o.list[i].num) }), h('div.n', { text: o.list[i].title }),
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
  function trackName(t, i) {
    var lang = { ar: 'Arabic', ara: 'Arabic', en: 'English', eng: 'English', fr: 'French', fra: 'French', fre: 'French', de: 'German', ger: 'German', deu: 'German', tr: 'Turkish', tur: 'Turkish', es: 'Spanish', spa: 'Spanish', it: 'Italian', ita: 'Italian' }[String(t.language || '').toLowerCase().split('-')[0]];
    return [lang || (t.language && t.language !== 'und' ? t.language : ''), t.label].filter(function (x, k, a) { return x && a.indexOf(x) === k; }).join(', ') || 'Track ' + (i + 1);
  }
  function openTracks(kind) {
    if (kind === 'text' && subs.list.length) { openSubtitleFiles(); return; }
    var list = tracks(kind), names = list.map(trackName), now = -1;
    list.forEach(function (t, i) { if (kind === 'audio' ? t.enabled : t.mode === 'showing') now = i; });
    if (kind === 'text') { names.unshift('Off'); now++; }
    openPanel({
      title: kind === 'audio' ? 'Audio' : 'Subtitles', count: names.length, idx: Math.max(0, now), now: now, nowLabel: 'On',
      row: function (i) { return [h('div.n', { text: names[i] })]; },
      pick: function (i) {
        list.forEach(function (t, k) { if (kind === 'audio') t.enabled = k === i; else t.mode = k === i - 1 ? 'showing' : 'disabled'; });
        showOsd();
      }
    });
  }

  /* ---------------- subtitle files ----------------
     Drawn by us and not by the video element, so they look the same on every TV. */
  function loadSubtitles(entry) {
    clearInterval(subs.timer);
    subs = { list: [], on: -1, cues: [], timer: null };
    drawSubtitle();
    if (!o.source.subtitles) return;
    var mine = subs;
    o.source.subtitles(entry).then(function (list) {
      if (mine !== subs || !list.length) return;
      subs.list = list;
      var want = Store.settings(), i = 0;
      list.forEach(function (s, k) { if (want.subsLang && s.label === want.subsLang) i = k; });
      if (!want.subsOff) useSubtitle(i);
      if (osdVisible()) renderOsd();
    });
  }
  function useSubtitle(i) {
    var mine = subs;
    clearInterval(subs.timer);
    subs.on = i; subs.cues = []; drawSubtitle();
    if (i < 0) return;
    o.source.subtitleText(subs.list[i]).then(function (t) {
      if (mine !== subs || subs.on !== i) return;
      subs.cues = parseVtt(t);
      clearInterval(subs.timer);
      subs.timer = setInterval(drawSubtitle, 200);
    }, function () { u.toast('The subtitle file could not be read'); });
  }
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
    var t = video.currentTime, text = subs.cues.filter(function (c) { return t >= c.from && t < c.to; }).map(function (c) { return c.text; }).join('\n');
    if (subsEl.textContent !== text) subsEl.textContent = text;
    subsEl.classList.toggle('hidden', !text || !!card);
    subsEl.classList.toggle('up', osdVisible());
  }
  function openSubtitleFiles() {
    var names = ['Off'].concat(subs.list.map(function (s) { return s.label; }));
    openPanel({ title: 'Subtitles', count: names.length, idx: subs.on + 1, now: subs.on + 1, nowLabel: 'On',
      row: function (i) { return [h('div.n', { text: names[i] })]; },
      pick: function (i) {
        Store.setSetting('subsOff', i === 0);
        if (i) Store.setSetting('subsLang', names[i]);
        useSubtitle(i - 1); showOsd();
      } });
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
  function hideOsd() { osdEl.classList.add('hidden'); button = null; jump = null; }

  function control(name, icon, size, main) {
    return h('div.ctl' + (main ? '.main' : '') + (button === name ? '.focused' : ''), { 'data-act': name }, [u.icon(icon, size)]);
  }
  function pill(name, label, icon, filled) {
    return h('div.btn' + (button === name ? '.focused' : ''), { 'data-act': name }, [icon ? u.icon(icon, 26, filled) : null, label]);
  }

  function renderOsd() {
    var entry = current();
    osdEl.innerHTML = '';
    osdEl.appendChild(h('div.osd-back', { 'data-act': 'back' }, [u.icon('back', 34), 'Back']));
    osdEl.appendChild(h('div.clock.osd-clock', { text: u.fmtClock(new Date()) }));
    var box = h('div.osd-bottom');
    osdEl.appendChild(box);
    if (o.kind === 'live') {
      var g = u.splitEpg(o.epg), info = h('div.info', null, [
        h('div.title', null, [entry.num ? h('span.num', { text: String(entry.num) }) : null, entry.name])
      ]);
      if (g.now) info.appendChild(h('div.now', null, [h('div.t', { text: g.now.title }),
        h('div.track', null, [h('div', { style: { width: g.pct + '%' } })]), h('span', { text: 'until ' + u.fmtClock(g.now.end) })]));
      if (g.next[0]) info.appendChild(h('div.sub', { text: 'Next at ' + u.fmtClock(g.next[0].start) + ': ' + g.next[0].title }));
      if (o.epg && !g.now && !g.next.length) info.appendChild(h('div.sub', { text: 'No TV guide for this channel' }));
      box.appendChild(h('div.ch', null, [u.channelLogo(entry), info]));
      var fav = Store.isFav(o.profileId, entry);
      box.appendChild(h('div.live-bar', null, [
        pill('channels', 'Channels', 'list'), pill('fav', fav ? 'In favorites' : 'Favorite', 'star', fav),
        h('div.hints', null, [h('b', { text: 'OK' }), 'Channel list', h('b.gap', { text: 'Up / Down' }), 'Change channel', h('b.gap', { text: 'Left' }), 'Recent', h('span.yellow'), 'Favorite'])
      ]));
      return;
    }
    var ep = o.kind === 'episode', many = hasList(), right = [];
    box.appendChild(h('div.title', { text: ep && o.series ? o.series.name : entry.title || entry.name }));
    box.appendChild(h('div.sub', null, [
      h('span', { text: ep ? 'Season ' + entry.season + ', episode ' + entry.num + (entry.title ? ': ' + entry.title : '') : o.kind === 'pc' ? 'On ' + ((IPTV.PC.link() || {}).name || 'your PC') : '' }),
      h('span', { id: 'osd-ends' })]));
    box.appendChild(h('div.timeline', null, [h('span', { id: 'osd-pos' }),
      h('div.progress' + (button || jump ? '' : '.focused'), null, [h('div.fill', { id: 'osd-fill' }), h('div.mark.hidden', { id: 'osd-mark' }), h('div.knob', { id: 'osd-knob' }), h('div.bubble.hidden', { id: 'osd-bubble' })]), h('span', { id: 'osd-dur' })]));
    if (jump) { box.appendChild(jumpStrip()); renderProgress(); placeJump(); return; }
    if (many) right.push(pill('episodes', ep ? 'Episodes' : 'Videos', 'list'));
    if (tracks('audio').length > 1) right.push(pill('audio', 'Audio'));
    if (subs.list.length || tracks('text').length) right.push(pill('subtitles', 'Subtitles'));
    box.appendChild(h('div.controls', null, [
      h('div.side', null, [pill('restart', 'From start', 'rewind'), isFinite(video.duration) && video.duration > 120 ? pill('jump', 'Go to', 'clock') : null]),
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
    bubble(pendingSeek !== null && !jump ? pos : null, st.seekFrom);
    document.getElementById('osd-pos').textContent = u.fmtTime(pos);
    document.getElementById('osd-dur').textContent = ok ? u.fmtTime(dur) : '';
    document.getElementById('osd-ends').textContent = ok ? 'Ends at ' + u.fmtClock(new Date(Date.now() + (dur - pos) * 1000)) : '';
  }

  /** Large time above the timeline while seeking or pointing. */
  function bubble(t, from) {
    var b = document.getElementById('osd-bubble');
    if (!b) return;
    b.classList.toggle('hidden', t === null);
    if (t === null) return;
    var d = from === undefined ? 0 : Math.round(t - from);
    b.style.left = Math.max(5, Math.min(95, t / video.duration * 100)) + '%';
    b.textContent = u.fmtTime(t);
    if (d) b.appendChild(h('span', { text: (d > 0 ? '+' : '−') + u.fmtTime(Math.abs(d)) }));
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
      h('div.jump-in', { id: 'osd-jump' }, jump.stops.map(function (t, i) { return h('div.stop' + (i === at ? '.here' : ''), { 'data-jump': String(i), text: t ? u.fmtTime(t) : 'Start' }); })),
      h('div.hints', null, [h('b', { text: 'OK' }), 'Go to this time', h('b.gap', { text: '0 to 9' }), 'Jump to 0% to 90%'])]);
  }
  function placeJump() {
    var strip = document.getElementById('osd-jump'), mark = document.getElementById('osd-mark');
    if (!strip) return;
    var shown = 10, first = Math.max(0, Math.min(jump.stops.length - shown, jump.idx - 4));
    strip.style.transform = 'translate3d(' + -first * STOP_W + 'px,0,0)';
    for (var i = 0; i < jump.stops.length; i++) strip.children[i].classList.toggle('focused', i === jump.idx);
    mark.classList.remove('hidden');
    mark.style.left = jump.stops[jump.idx] / video.duration * 100 + '%';
    keepOsd();
  }
  function pickJump() { var t = jump.stops[jump.idx]; jump = null; seekTo(t, 0); }
  function jumpKey(code) {
    if (code === KEY.LEFT || code === KEY.RIGHT) { jump.idx = Math.max(0, Math.min(jump.stops.length - 1, jump.idx + (code === KEY.LEFT ? -1 : 1))); placeJump(); return true; }
    if (code === KEY.ENTER) { pickJump(); return true; }
    if (code === KEY.UP || code === KEY.DOWN || code === KEY.BACK || code === KEY.ESC) { jump = null; showOsd(); return true; }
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
    if (!o || o.kind === 'live') return;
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
      showOsd();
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
    u.toast(on ? 'Added to favorites' : 'Removed from favorites', 1500);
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
      case 'audio': openTracks('audio'); break;
      case 'subtitles': openTracks('text'); break;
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
    numBuffer += d;
    u.toast('Channel ' + numBuffer, 1600);
    clearTimeout(numTimer);
    numTimer = setTimeout(function () {
      var target = numBuffer; numBuffer = '';
      if (!o) return;
      for (var i = 0; i < o.list.length; i++) {
        if (String(o.list[i].num) === target) { closePanel(); go(i); return; }
      }
      u.toast('Channel ' + target + ' not found', 2000);
    }, 1500);
  }

  function panelKey(code) {
    switch (code) {
      case KEY.UP: movePanel(-1); break;
      case KEY.DOWN: movePanel(1); break;
      case KEY.CH_UP: movePanel(-PANEL_ROWS); break;
      case KEY.CH_DOWN: movePanel(PANEL_ROWS); break;
      case KEY.ENTER: pickPanel(); break;
      case KEY.YELLOW: if (panel.live) toggleFav(o.list[panel.idx]); break;
      case KEY.LEFT: case KEY.RIGHT: case KEY.BACK: case KEY.ESC: closePanel(); if (!card) showOsd(); break;
      default: return false;
    }
    return true;
  }
  function cardKey(code) {
    if (code === KEY.LEFT || code === KEY.RIGHT) {
      card.idx = Math.max(0, Math.min(card.buttons.length - 1, card.idx + (code === KEY.LEFT ? -1 : 1)));
      renderCard(); return true;
    }
    if (code === KEY.ENTER) { pickCard(card.idx); return true; }
    if (code === KEY.BACK || code === KEY.ESC) { Player.close(!card.error); return true; }
    return !(o.kind === 'live');   // on live TV up/down and numbers still change the channel
  }

  var Player = {
    init: init,
    isOpen: function () { return !!o; },

    open: function (opts) {
      o = opts;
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
      if (finished !== true) saveResume();
      clearInterval(saveTimer); clearInterval(tickTimer); clearInterval(subs.timer);
      subs = { list: [], on: -1, cues: [], timer: null }; drawSubtitle();
      [osdTimer, seekTimer, zapTimer, retryTimer, numTimer].forEach(clearTimeout);
      zapTimer = retryTimer = null; pendingSeek = null; numBuffer = '';
      stop(); unfreeze(); jump = null;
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
      if (jump && jumpKey(code)) return true;
      var live = o.kind === 'live';
      switch (code) {
        case KEY.BACK: case KEY.ESC: case KEY.STOP: Player.close(); return true;
        case KEY.ENTER: if (live) openChannels(); else if (button && osdVisible()) act(button); else togglePause(); return true;
        case KEY.PLAY: if (!live && st.userPaused) togglePause(); return true;
        case KEY.PAUSE: if (!live && !st.userPaused) togglePause(); return true;
        case KEY.PLAYPAUSE: if (!live) togglePause(); return true;
        case KEY.RW: if (!live) seekBy(-60); return true;
        case KEY.FF: if (!live) seekBy(60); return true;
        case KEY.LEFT: case KEY.RIGHT:
          if (live) { if (code === KEY.LEFT) openRecent(); else showOsd(); }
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
