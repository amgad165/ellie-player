/* The provider's lists, prepared for a TV: saved on the TV, cleaned up, and searchable.
 *   IPTV.text     norm() makes names comparable, parse() reads "4K", "dubbed"... out of a title,
 *                 catNames() shortens names written in two languages
 *   IPTV.Cache    one saved text per playlist and type (IndexedDB; localStorage is too small)
 *   IPTV.Library  get(type) -> Promise<{cats, items}>; copies of one movie share item.group
 *   IPTV.search   ranked search that forgives word order, symbols and small typing mistakes
 */
(function () {
  'use strict';
  var IPTV = window.IPTV;

  /* ======================= text ======================= */
  var MARKS = /[\u0300-\u036f\u064b-\u065f\u0670\u0640]/g;     // accents, Arabic vowel signs, tatweel
  var BREAKS = /[\s!-\/:-@\[-`{-~\u00a0-\u00bf\u2000-\u206f\u3000-\u303f\u060c\u061b\u061f\u066a-\u066d\u06d4]+/g;

  /** "Spider-Man: Homecoming" -> "spider man homecoming". Letters people mix up in Arabic become the same letter. */
  function norm(s) {
    s = String(s || '').toLowerCase();
    if (/[^\x00-\x7f]/.test(s)) {
      s = s.normalize('NFKD').replace(MARKS, '').replace(/[\u0671\u0622\u0623\u0625]/g, '\u0627').replace(/[\u0649\u06cc]/g, '\u064a')
        .replace(/\u0629/g, '\u0647').replace(/\u06a9/g, '\u0643').replace(/[\u2018\u2019\u02bc]/g, '')
        .replace(/[\u0660-\u0669]/g, function (d) { return String(d.charCodeAt(0) - 0x660); });
    }
    return s.replace(/'/g, '').replace(BREAKS, ' ').trim();
  }

  var TAGS = [
    ['4K', /(^|[\s\-_.|(\[])(4k|uhd|2160p)(?=$|[\s\-_.|)\]])/i],
    ['3D', /(^|[\s\-_.|(\[])3d(?=$|[\s\-_.|)\]])/i],
    ['Cinema recording', /(^|[\s\-_.|(\[])(hd)?cam(rip)?(?=$|[\s\-_.|)\]])/i],
    ['Dubbed', /(^|[\s\-_.|(\[])(\u0645\u062f\u0628\u0644\u062c[\u0647\u0629]?|dub(bed)?)(?=$|[\s\-_.|)\]])/i],
    ['Subtitled', /(^|[\s\-_.|(\[])(\u0645\u062a\u0631\u062c\u0645[\u0647\u0629]?|sub(bed|titled)?)(?=$|[\s\-_.|)\]])/i],
    ['', /(^|[\s\-_.|(\[])(fhd|hd|1080p|720p)(?=$|[\s\-_.|)\]])/i]
  ];
  /** "Sinners (4K)" -> {title: "Sinners", tags: ["4K"]} */
  function parse(name) {
    var t = String(name || '').trim(), tags = [];
    TAGS.forEach(function (x) { if (x[1].test(t)) { t = t.replace(x[1], '$1'); if (x[0]) tags.push(x[0]); } });
    t = t.replace(/\(\s*\)|\[\s*\]/g, ' ').replace(/\s+/g, ' ').replace(/^[\s\-_|]+|[\s\-_|]+$/g, '');
    return norm(t) ? { title: t, tags: tags } : { title: String(name || '').trim(), tags: [] };   // a movie called "Cam"
  }
  /** Providers write a category twice: "NETFLIX 2026 | نتفلكس". Gives {id: the half in the language of the app, with its numbers}. */
  var ARABIC = /[\u0600-\u06ff]/, LATIN = /[a-z]/i;
  var KEEP = [['ramadan', 'رمضان'], ['cartoon', 'كرتون']];     // often written in one language only
  function catNames(cats) {
    var out = {}, used = {}, mine = IPTV.rtl ? ARABIC : LATIN, other = IPTV.rtl ? LATIN : ARABIC;
    function short(name) {
      var parts = name.split('|').map(function (p) { return p.trim(); }).filter(Boolean);
      var keep = parts.filter(function (p) { return mine.test(p) || !other.test(p); });
      if (keep.length === parts.length || !keep.some(function (p) { return mine.test(p); })) return name;
      var s = keep.join(' ');
      parts.forEach(function (p) {
        if (keep.indexOf(p) < 0) p.split(/\s+/).forEach(function (w) { if (/\d/.test(w) && s.indexOf(w) < 0) s += ' ' + w; });
      });
      KEEP.forEach(function (w) { if (norm(name).indexOf(w[0]) >= 0 && norm(s).indexOf(IPTV.rtl ? w[1] : w[0]) < 0) s = (IPTV.rtl ? w[1] : w[0]) + ' ' + s; });
      return s;
    }
    cats.forEach(function (c) { var s = short(c.name), k = norm(s); used[k] = (used[k] || 0) + 1; out[c.id] = s; });
    cats.forEach(function (c) { if (used[norm(out[c.id])] > 1) out[c.id] = c.name; });     // two would look the same: full names
    return out;
  }
  IPTV.text = { norm: norm, parse: parse, catNames: catNames };

  /* ======================= saved lists ======================= */
  var dbp = null;
  function db() {
    if (!dbp) dbp = new Promise(function (ok) {
      try {
        var r = indexedDB.open('ellie', 1);
        r.onupgradeneeded = function () { r.result.createObjectStore('lists'); };
        r.onsuccess = function () { ok(r.result); };
        r.onerror = r.onblocked = function () { ok(null); };
      } catch (e) { ok(null); }
    });
    return dbp;
  }
  /** Never fails: without a working database the lists are simply downloaded again. */
  function store(mode, run) {
    return db().then(function (d) {
      if (!d) return null;
      return new Promise(function (ok) {
        try {
          var tx = d.transaction('lists', mode), req = run(tx.objectStore('lists'));
          tx.oncomplete = function () { ok(req && req.result !== undefined ? req.result : null); };
          tx.onerror = tx.onabort = function () { ok(null); };
        } catch (e) { ok(null); }
      });
    });
  }
  var Cache = {
    get: function (k) { return store('readonly', function (s) { return s.get(k); }); },
    set: function (k, v) { return store('readwrite', function (s) { s.put(v, k); return null; }); },
    del: function (k) { return store('readwrite', function (s) { s.delete(k); return null; }); },
    drop: function (id) { return store('readwrite', function (s) { ['live', 'vod', 'series'].forEach(function (t) { s.delete(id + '.' + t); }); return null; }); }
  };
  IPTV.Cache = Cache;

  /* Saved as rows without field names, which is about half the size. */
  var FIELDS = ['id', 'name', 'img', 'cat', 'num', 'rating', 'ext', 'added', 'year', 'epg', 'url', 'kind', 'arch'];
  function pack(d) {
    return JSON.stringify({ v: 1, ts: d.ts, cats: d.cats, rows: d.items.map(function (it) {
      var r = FIELDS.map(function (f) { return it[f] === undefined || it[f] === '' ? null : it[f]; });
      while (r.length && r[r.length - 1] === null) r.pop();
      return r;
    }) });
  }
  function unpack(text, type) {
    var d;
    try { d = JSON.parse(text); } catch (e) { return null; }
    if (!d || d.v !== 1) return null;
    d.items = d.rows.map(function (r) {
      var it = { type: type };
      for (var i = 0; i < r.length; i++) if (r[i] !== null) it[FIELDS[i]] = r[i];
      if (it.kind === 'series') it.type = 'vod';     // episodes of an M3U list are single videos
      if (!it.name) it.name = '';
      return it;
    });
    delete d.rows;
    return d;
  }

  /** fn for every element, in short slices, so the remote keeps responding while 20,000 names are prepared. */
  function each(list, fn) {
    return new Promise(function (ok) {
      var i = 0;
      (function slice() {
        var end = Date.now() + 12;
        while (i < list.length) { fn(list[i], i); i++; if (i % 50 === 0 && Date.now() > end) { setTimeout(slice, 0); return; } }
        ok();
      })();
    });
  }

  function file(url) { var m = /([^\/?]+?)(_big|_small)?\.\w+(\?|$)/.exec(url || ''); return m ? m[1] : ''; }
  /** Same title is not enough ("The Karate Kid" of 1984 and 2010): the poster or the rating must agree too. */
  function sameMovie(a, b) {
    var fa = file(a.img), fb = file(b.img);
    if (fa && fa === fb) return true;
    var ra = Number(a.rating) || 0, rb = Number(b.rating) || 0, d = Math.abs(ra - rb);
    if (ra && rb && d < 0.05) return true;
    return a.tags.join() !== b.tags.join() && (!ra || !rb || d <= 0.3);
  }

  function prepare(type, d) {
    var titles = Object.create(null);
    d.byId = Object.create(null);
    return each(d.items, function (it) {
      d.byId[it.id] = it;
      if (it.type !== 'vod' || it.kind === 'series') { it.n = ' ' + norm(it.name) + ' '; return; }
      var p = parse(it.name), key = norm(p.title), groups = titles[key] || (titles[key] = []), g = null;
      it.title = p.title; it.tags = p.tags; it.n = ' ' + key + ' ';
      for (var i = 0; i < groups.length && !g; i++) if (sameMovie(groups[i][0], it)) g = groups[i];
      if (g) g.push(it); else groups.push(g = [it]);
      it.group = g;
    }).then(function () { return d; });
  }

  /* ======================= library ======================= */
  var STALE = 3600000;   // saved lists older than an hour are renewed in the background

  /** key: playlist id for saving, or null. fresh: do not use what was saved. */
  function Library(source, key, fresh) {
    this.source = source; this.key = key; this.fresh = !!fresh;
    this.data = {}; this.pending = {}; this.onChange = null;
  }
  Library.prototype.peek = function (type) { return this.data[type] || null; };
  Library.prototype.find = function (type, id) { var d = this.data[type]; return (d && d.byId[id]) || null; };

  Library.prototype.get = function (type) {
    var self = this;
    if (this.data[type]) return Promise.resolve(this.data[type]);
    if (this.pending[type]) return this.pending[type];
    var saved = this.key && !this.fresh ? Cache.get(this.key + '.' + type) : Promise.resolve(null);
    var p = this.pending[type] = saved.then(function (text) {
      var d = text && unpack(text, type);
      return d ? prepare(type, d) : self.download(type);
    }).then(function (d) { delete self.pending[type]; self.data[type] = d; return d; },
      function (e) { delete self.pending[type]; throw e; });
    return p;
  };

  Library.prototype.download = function (type) {
    var self = this, src = this.source;
    return Promise.all([src.categories(type), src.streams(type)]).then(function (r) {
      return prepare(type, { ts: Date.now(), cats: r[0], items: r[1] });
    }).then(function (d) {
      if (self.key) setTimeout(function () { Cache.set(self.key + '.' + type, pack(d)); }, 1500);
      if (src.forget) src.forget(type);     // the raw answer is not needed twice
      return d;
    });
  };

  /** Renew old lists one after another, but never while a video plays: parsing would disturb it. */
  Library.prototype.refresh = function () {
    var self = this, types = ['vod', 'series', 'live'];
    clearTimeout(this.timer);
    (function next() {
      if (self.closed) return;
      if (IPTV.Player.isOpen()) { self.timer = setTimeout(next, 30000); return; }
      var t = types.shift();
      if (!t) return;
      var d = self.data[t];
      if (d && Date.now() - d.ts < STALE) { next(); return; }
      (d ? self.download(t) : self.get(t)).then(function (n) {
        if (self.closed) return;
        self.data[t] = n;
        if (self.onChange) self.onChange(t);
        self.timer = setTimeout(next, 1500);
      }, function () { self.timer = setTimeout(next, 1500); });
    })();
  };
  Library.prototype.close = function () { this.closed = true; this.onChange = null; clearTimeout(this.timer); };
  IPTV.Library = Library;

  /** One entry per movie: the first of its copies in this list stands for all of them. */
  IPTV.unique = function (items) {
    var seen = typeof Set === 'function' ? new Set() : null;
    return items.filter(function (it) {
      if (!it.group || it.group.length === 1 || !seen) return true;
      if (seen.has(it.group)) return false;
      seen.add(it.group); return true;
    });
  };

  /* ======================= search ======================= */
  var AL = '\u0627\u0644';     // Arabic "the"

  function score(it, tokens, whole) {
    var n = it.n, s = 0;
    for (var i = 0; i < tokens.length; i++) {
      var t = tokens[i], at = n.indexOf(' ' + t);
      if (at >= 0) s += n.charAt(at + 1 + t.length) === ' ' || n.indexOf(' ' + t + ' ') >= 0 ? 4 : 3;
      else if (n.indexOf(' ' + AL + t) >= 0) s += 3;
      else if (t.length > 2 && n.indexOf(t) >= 0) s += 1;
      else return 0;
    }
    if (n === ' ' + whole + ' ') s += 12;
    else if (n.indexOf(' ' + whole) === 0) s += 5;
    else if (n.indexOf(' ' + whole) > 0) s += 2;
    return s + Math.min(10, Number(it.rating) || 0) / 10 + (it.type === 'live' ? 0 : 1 / (1 + n.length / 20));
  }

  function sorted(hits) { hits.sort(function (a, b) { return b.s - a.s; }); return hits.map(function (h) { return h.it; }); }

  /** Typing mistakes between two words: missing, extra, wrong or swapped letters. Stops counting above max. */
  function distance(a, b, max) {
    if (Math.abs(a.length - b.length) > max) return max + 1;
    var pp = [], p = [], c, i, j;
    for (j = 0; j <= b.length; j++) p[j] = j;
    for (i = 1; i <= a.length; i++) {
      c = [i]; var low = i;
      for (j = 1; j <= b.length; j++) {
        var same = a.charCodeAt(i - 1) === b.charCodeAt(j - 1);
        c[j] = Math.min(p[j] + 1, c[j - 1] + 1, p[j - 1] + (same ? 0 : 1));
        if (i > 1 && j > 1 && a.charCodeAt(i - 1) === b.charCodeAt(j - 2) && a.charCodeAt(i - 2) === b.charCodeAt(j - 1)) c[j] = Math.min(c[j], pp[j - 2] + 1);
        if (c[j] < low) low = c[j];
      }
      if (low > max) return max + 1;
      pp = p; p = c;
    }
    return p[b.length];
  }

  var words = null, wordsOf = null;
  function vocabulary(lists) {
    var sign = Object.keys(lists).map(function (k) { return lists[k]; });
    if (wordsOf && wordsOf.length === sign.length && wordsOf.every(function (l, i) { return l === sign[i]; })) return words;
    words = Object.create(null); wordsOf = sign;
    ['vod', 'series', 'live', 'pc'].forEach(function (k) {
      (lists[k] || []).forEach(function (it) { it.n.split(' ').forEach(function (w) { if (w.length > 3) words[w] = (words[w] || 0) + (k === 'live' ? 0.2 : 1); }); });
    });
    return words;
  }
  /** The most likely words the user meant, or null when the word exists as typed. */
  function repair(token, vocab) {
    if (token.length < 4 || /^\d+$/.test(token)) return null;
    var max = token.length > 6 ? 2 : 1, best = [], first = token.charAt(0);
    for (var w in vocab) {
      if (w.indexOf(token) >= 0) return null;
      if (w.charAt(0) !== first && w.indexOf(AL) !== 0) continue;
      var x = w.charAt(0) !== first ? w.slice(2) : w;
      var d = Math.min(distance(token, x, max), x.length > token.length + 1 ? distance(token, x.slice(0, token.length), 1) + 0.6 : 99);
      if (d <= max) best.push({ w: w, d: d, c: vocab[w] });
    }
    best.sort(function (a, b) { return a.d - b.d || b.c - a.c; });
    return best.length ? best[0].w : null;
  }

  /** lists: {vod:[prepared items], series, live, pc} -> {vod:[...], ..., total, corrected} */
  IPTV.search = function (query, lists) {
    var whole = norm(query), out = { total: 0, corrected: null };
    var keys = Object.keys(lists);
    keys.forEach(function (k) { out[k] = []; });
    if (!whole) return out;

    function pass(q) {
      var tokens = q.split(' '), total = 0;
      keys.forEach(function (k) {
        var hits = [];
        lists[k].forEach(function (it) { var s = score(it, tokens, q); if (s) hits.push({ it: it, s: s }); });
        out[k] = IPTV.unique(sorted(hits)); total += out[k].length;
      });
      return total;
    }
    out.total = pass(whole);

    // "spiderman" and "spider man" are the same to a person
    if (out.total < 30 && whole.length > 3) {
      var glued = whole.replace(/ /g, '');
      keys.forEach(function (k) {
        var have = out[k], more = lists[k].filter(function (it) { return it.n.length > glued.length && it.n.replace(/ /g, '').indexOf(glued) >= 0 && have.indexOf(it) < 0; });
        if (more.length) out[k] = IPTV.unique(have.concat(more));
      });
      out.total = keys.reduce(function (n, k) { return n + out[k].length; }, 0);
    }
    if (!out.total && whole.length > 3) {
      var vocab = vocabulary(lists), changed = false;
      var fixed = whole.split(' ').map(function (t) { var w = repair(t, vocab); if (w) changed = true; return w || t; }).join(' ');
      if (changed) { out.total = pass(fixed); if (out.total) out.corrected = fixed; }
    }
    return out;
  };
})();
