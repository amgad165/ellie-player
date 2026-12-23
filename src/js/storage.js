/* Everything persisted on the TV lives in localStorage (per app, survives restarts). */
(function () {
  'use strict';
  var IPTV = window.IPTV;
  var PREFIX = 'iptvp.';

  function read(key, fallback) {
    try {
      var v = localStorage.getItem(PREFIX + key);
      return v === null ? fallback : JSON.parse(v);
    } catch (e) { return fallback; }
  }
  function write(key, value) {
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
      localStorage.removeItem(PREFIX + 'fav.' + id);
      localStorage.removeItem(PREFIX + 'resume.' + id);
      if (Store.activeId() === id) Store.setActive(null);
    },
    activeId: function () { return read('active', null); },
    setActive: function (id) { write('active', id); },

    /* ---- connected computer (pc.js): {id, name, address, token} ---- */
    pc: function () { return read('pc', null); },
    setPc: function (p) { write('pc', p); },

    /* ---- settings ---- */
    settings: function () {
      var s = read('settings', {});
      return {
        liveFormat: s.liveFormat || 'm3u8',          // 'm3u8' or 'ts'
        subsOff: !!s.subsOff, subsLang: s.subsLang || '',   // last subtitle choice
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
      // keep the 60 most recent entries
      var keys = Object.keys(all).sort(function (a, b) { return all[b].ts - all[a].ts; });
      keys.slice(60).forEach(function (k) { delete all[k]; });
      write('resume.' + pid, all);
    },
    continueWatching: function (pid) {
      var all = Store.resumeAll(pid);
      return Object.keys(all).map(function (k) { return all[k]; })
        .filter(function (r) { return Store.adultUnlocked || !r.item.adult; })
        .sort(function (a, b) { return b.ts - a.ts; }).slice(0, 20);
    }
  };

  /** Keep only what is needed to show/play an item later (localStorage is small). */
  function slim(item) {
    return { type: item.type, id: item.id, name: item.name, img: item.img, cat: item.cat,
      num: item.num, ext: item.ext, url: item.url, epg: item.epg, adult: item.adult };
  }
  Store.slim = slim;

  IPTV.Store = Store;
})();
