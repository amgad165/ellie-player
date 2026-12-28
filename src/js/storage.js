/* Everything persisted on the TV lives in localStorage (per app, survives restarts). */
(function () {
  'use strict';
  var IPTV = window.IPTV;
  var PREFIX = 'iptvp.';

  var mem = {};      // already parsed values: a poster grid asks for the history of every movie

  function read(key, fallback) {
    if (mem[key] !== undefined) return mem[key];
    try {
      var v = localStorage.getItem(PREFIX + key);
      if (v === null) return fallback;
      return (mem[key] = JSON.parse(v));
    } catch (e) { return fallback; }
  }
  function write(key, value) {
    mem[key] = value;
    try { localStorage.setItem(PREFIX + key, JSON.stringify(value)); }
    catch (e) { /* quota exceeded: drop silently, the app still works for this session */ }
  }

  function uid() { return Date.now().toString(36) + Math.random().toString(36).slice(2, 7); }

  var Store = {
    /* ---- parental PIN: adult categories stay hidden until it is entered (per app session) ---- */
    adultUnlocked: false,
    pin: function () { return read('pin', null); },
    setPin: function (p) { write('pin', p); },

    /* ---- profiles: {id, name, type:'xtream'|'m3u'|'pc' (videos of a computer only), server, username, password, url} ---- */
    profiles: function () { return read('profiles', []); },
    saveProfile: function (p) {
      var list = Store.profiles();
      if (!p.id) { p.id = uid(); list.push(p); }
      else list = list.map(function (x) { return x.id === p.id ? p : x; });
      write('profiles', list);
      return p;
    },
    deleteProfile: function (id) {
      write('profiles', Store.profiles().filter(function (p) { return p.id !== id; }));
      ['fav.', 'resume.', 'history.', 'watched.', 'view.', 'searches.', 'account.'].forEach(function (k) { delete mem[k + id]; localStorage.removeItem(PREFIX + k + id); });
      IPTV.Cache.drop(id); IPTV.Subs.forget(id);
      if (Store.activeId() === id) Store.setActive(null);
    },
    /* ---- last known account of a playlist, so the app can open before the provider has answered ---- */
    account: function (id) { var a = read('account.' + id, null); if (a && a.expires) a.expires = new Date(a.expires); return a; },
    setAccount: function (id, a) { write('account.' + id, a); },
    activeId: function () { return read('active', null); },
    setActive: function (id) { write('active', id); },

    /* ---- connected computer (pc.js): {id, name, address, token} ---- */
    pc: function () { return read('pc', null); },
    setPc: function (p) { write('pc', p); },

    /* ---- online subtitles (subtitles.js): own account {user, pass, token, at, host}, and the videos that have saved subtitles, newest first ---- */
    subsAccount: function () { return read('subsaccount', null); },
    setSubsAccount: function (a) { write('subsaccount', a); },
    /** Adds a video and returns the ones that are too old to keep; without a key: forgets and returns all. */
    subsKeys: function (pid, key, keep) {
      var all = read('subs.' + pid, []);
      if (!key) { delete mem['subs.' + pid]; localStorage.removeItem(PREFIX + 'subs.' + pid); return all; }
      all = [key].concat(all.filter(function (k) { return k !== key; }));
      write('subs.' + pid, all.slice(0, keep));
      return all.slice(keep);
    },

    /* ---- settings ---- */
    settings: function () {
      var s = read('settings', {});
      return {
        liveFormat: s.liveFormat || 'm3u8',          // 'm3u8' or 'ts'
        sort: s.sort || 'list', prefer4k: !!s.prefer4k,     // order of movies and series; last picked version
        subsOff: !!s.subsOff, subsLang: s.subsLang || '', subsFind: s.subsFind || 'ar,en',   // (subsFind: languages to search online)
        // last subtitle choice
        picture: s.picture || 'fit', pictureLive: s.pictureLive || 'fit', audioLang: s.audioLang || '',      // player options
        theme: s.theme || 'midnight', layout: s.layout || 'cinema', xmasSkip: s.xmasSkip || 0,       // look.js
        subsSize: s.subsSize || 'm', subsColor: s.subsColor || 'white', subsBack: s.subsBack || 'none', subsPlace: s.subsPlace || 'low',
        hideAdult: !Store.adultUnlocked
      };
    },
    setSetting: function (k, v) { var s = read('settings', {}); s[k] = v; write('settings', s); },

    /* ---- favorites: per profile, {live:[item], vod:[item], series:[item]} ---- */
    favorites: function (pid) { return read('fav.' + pid, { live: [], vod: [], series: [] }); },
    isFav: function (pid, item) {
      return Store.favorites(pid)[item.type].some(function (x) { return String(x.id) === String(item.id); });
    },
    toggleFav: function (pid, item) {
      var f = Store.favorites(pid);
      var list = f[item.type];
      var i = list.findIndex(function (x) { return String(x.id) === String(item.id); });
      if (i >= 0) list.splice(i, 1);
      else list.unshift(slim(item));
      write('fav.' + pid, f);
      return i < 0;
    },

    /* ---- resume points: key -> {pos, dur, ts, item, ep} ---- */
    resumeAll: function (pid) { return read('resume.' + pid, {}); },
    getResume: function (pid, key) { return Store.resumeAll(pid)[key] || null; },
    setResume: function (pid, key, data) {
      var all = Store.resumeAll(pid);
      if (data) all[key] = data; else delete all[key];
      // keep the most recent entries
      var keys = Object.keys(all).sort(function (a, b) { return all[b].ts - all[a].ts; });
      keys.slice(150).forEach(function (k) { delete all[k]; });
      write('resume.' + pid, all);
    },
    /** Newest first; of a series only the episode watched last. */
    continueWatching: function (pid) {
      var all = Store.resumeAll(pid), shows = {};
      return Object.keys(all).map(function (k) { return all[k]; })
        .filter(function (r) { return Store.adultUnlocked || !r.item.adult; })
        .sort(function (a, b) { return b.ts - a.ts; })
        .filter(function (r) { if (!r.ep) return true; if (shows[r.item.id]) return false; return (shows[r.item.id] = true); }).slice(0, 20);
    },

    /* ---- what was watched: newest first, one entry per movie, series or channel ---- */
    history: function (pid, type) {
      return read('history.' + pid, []).filter(function (x) { return (!type || x.item.type === type) && (Store.adultUnlocked || !x.item.adult); });
    },
    addHistory: function (pid, item, ep) {
      var kept = { live: 0, other: 0 }, list = read('history.' + pid, []).filter(function (x) { return !(x.item.type === item.type && String(x.item.id) === String(item.id)); });
      list.unshift({ ts: Date.now(), item: slim(item), ep: ep || null });
      write('history.' + pid, list.filter(function (x) { var k = x.item.type === 'live' ? 'live' : 'other'; return ++kept[k] <= (k === 'live' ? 30 : 100); }));
    },
    clearHistory: function (pid) { IPTV.Subs.forget(pid); ['history.', 'resume.', 'watched.', 'searches.'].forEach(function (k) { delete mem[k + pid]; localStorage.removeItem(PREFIX + k + pid); }); },

    /* ---- watched to the end: key ('vod:1' or 'ep:7') -> time ---- */
    isWatched: function (pid, key) { return !!read('watched.' + pid, {})[key]; },
    setWatched: function (pid, key, on) {
      var all = read('watched.' + pid, {});
      if (on) all[key] = Math.floor(Date.now() / 1000); else delete all[key];
      var keys = Object.keys(all);
      if (keys.length > 3000) keys.sort(function (a, b) { return all[a] - all[b]; }).slice(0, 200).forEach(function (k) { delete all[k]; });
      write('watched.' + pid, all);
    },

    /* ---- where the user was in Live TV, Movies and Series: {type: {cat, id, i}} ---- */
    view: function (pid, type) { return read('view.' + pid, {})[type] || null; },
    setView: function (pid, type, v) { var all = read('view.' + pid, {}); all[type] = v; write('view.' + pid, all); },

    /* ---- recent searches ---- */
    searches: function (pid) { return read('searches.' + pid, []); },
    addSearch: function (pid, q) {
      write('searches.' + pid, [q].concat(Store.searches(pid).filter(function (x) { return x.toLowerCase() !== q.toLowerCase(); })).slice(0, 8));
    }
  };

  /** Keep only what is needed to show/play an item later (localStorage is small). */
  function slim(item) {
    return { type: item.type, id: item.id, name: item.name, title: item.title, img: item.img, cat: item.cat, rating: item.rating,
      num: item.num, ext: item.ext, url: item.url, epg: item.epg, adult: item.adult, arch: item.arch };
  }
  Store.slim = slim;

  IPTV.Store = Store;
})();
