/* Online subtitles from OpenSubtitles.com (REST API: https://opensubtitles.stoplight.io/docs/opensubtitles-api).
 *   Subs.available()             false until config.js has the key of the app
 *   Subs.search(video, text)     video: {name, year, season, episode, series, tmdb: Promise, hashUrl}; text: typed by the user instead
 *   Subs.download(result)        one of the downloads of the day; rejects with code 'signin' or 'quota'
 *   Subs.saved / Subs.save       subtitles, choice and timing of a video, kept on the TV so nothing is downloaded twice
 * Their rules: every user signs in with an own account after 5 downloads a day, and the credit is shown where subtitles are chosen. */
(function () {
  'use strict';
  var IPTV = window.IPTV, T = IPTV.t, u = IPTV.util, h = u.h, Store = IPTV.Store, Cache = IPTV.Cache;
  var KEEP = 60, NAMES = { ar: T('Arabic'), en: T('English'), fr: T('French'), de: T('German'), es: T('Spanish'), it: T('Italian'), tr: T('Turkish'), fa: T('Persian'), ur: T('Urdu'), hi: T('Hindi'), ku: T('Kurdish'), ru: T('Russian'), uk: T('Ukrainian'),
    'pt-pt': T('Portuguese'), 'pt-br': T('Portuguese (Brazil)'), nl: T('Dutch'), pl: T('Polish'), ro: T('Romanian'), el: T('Greek'), sv: T('Swedish'), id: T('Indonesian'), ms: T('Malay'), 'zh-cn': T('Chinese'), ja: T('Japanese'), ko: T('Korean') };
  var DEV_PROXY = location.protocol === 'http:' && /^(localhost|127\.0\.0\.1)$/.test(location.hostname);

  function fail(msg, code) { var e = new Error(msg); e.userMessage = msg; e.code = code; return e; }
  function config() { return IPTV.config.subtitles || {}; }

  /* ======================= names ======================= */
  var JUNK = /\b(2160p|1080[pi]|720p|480p|4k|uhd|hdr|blu-?ray|b[rd]rip|web[- ]?dl|web-?rip|hdtv|dvd-?rip|hd-?cam|x26[45]|h ?26[45]|hevc|remux|proper|extended)\b.*$/i;
  var PREFIX = /^\s*(\[[^\]]*\]|(ar|en|fr|tr|de|es|us|uk|4k)\s*[|\-]+\s)\s*/i;
  /** "Breaking.Bad.S01E02.720p" -> {name: "Breaking Bad", season: 1, episode: 2}; "Sinners (2025)" -> {name: "Sinners", year: 2025} */
  function guess(name) {
    var s = String(name || '').replace(/^.*\s\/\s/, ''), out = {}, parts = s.split('|').filter(function (p) { return p.trim(); });
    if (parts.length > 1) s = parts.filter(function (p) { return /[a-z]{3}/i.test(p); })[0] || parts[0];     // a name in two languages
    if (s.trim().indexOf(' ') < 0) s = s.replace(/[._]+/g, ' ');
    s = s.replace(PREFIX, '');
    var ep = /\bs(\d{1,2})[\s.]*e(\d{1,3})\b/i.exec(s) || /\b(\d{1,2})x(\d{2,3})\b/i.exec(s);
    if (ep) { out.season = Number(ep[1]); out.episode = Number(ep[2]); s = s.slice(0, ep.index); }
    s = s.replace(JUNK, '');
    var y = /^(.*\S)[\s(\[]+((?:19|20)\d\d)\b/.exec(s);
    if (y) { s = y[1]; out.year = Number(y[2]); }
    out.name = s.replace(/[\s\-_.(\[]+$/, '').replace(/\s+/g, ' ').trim() || String(name || '').trim();
    return out;
  }

  /* ======================= exact file (videos of the PC) ======================= */
  function range(url, value) {
    return new Promise(function (ok, no) {
      var x = new XMLHttpRequest();
      x.open('GET', url); x.responseType = 'arraybuffer'; x.timeout = 8000;
      x.setRequestHeader('Range', 'bytes=' + value);
      x.onload = function () { if (x.status === 206 && x.response) ok({ data: new Uint8Array(x.response), size: Number((/\/(\d+)$/.exec(x.getResponseHeader('Content-Range') || '') || [])[1]) }); else no(new Error('range')); };
      x.onerror = x.ontimeout = function () { no(new Error('range')); };
      x.send();
    });
  }
  /** Size + all 64-bit numbers of the first and last 64 KB, as OpenSubtitles defines it. Four 16-bit parts, because old TVs have no BigInt. */
  function hashOf(size, a, b) {
    var p = [size % 65536, Math.floor(size / 65536) % 65536, Math.floor(size / 4294967296) % 65536, 0];
    [a, b].forEach(function (d) {
      for (var i = 0; i + 7 < d.length; i += 8) for (var k = 0; k < 4; k++) p[k] += d[i + k * 2] + d[i + k * 2 + 1] * 256;
    });
    for (var k = 0; k < 3; k++) { p[k + 1] += Math.floor(p[k] / 65536); p[k] %= 65536; }
    p[3] %= 65536;
    return p.reverse().map(function (x) { return ('000' + x.toString(16)).slice(-4); }).join('');
  }
  function fileHash(url) {
    return range(url, '0-65535').then(function (a) {
      if (!(a.size >= 131072)) throw new Error('small');
      return range(url, (a.size - 65536) + '-' + (a.size - 1)).then(function (b) { return hashOf(a.size, a.data, b.data); });
    });
  }

  /* ======================= requests ======================= */
  /** One more try after a short wait when the connection or the service failed; not when the service said no. */
  function twice(run) {
    function again() { if (Subs.onRetry) Subs.onRetry(); return new Promise(function (ok) { setTimeout(ok, 1500); }).then(run); }
    return run().then(function (r) { return r.status >= 500 || r.status === 429 ? again() : r; }, again);
  }
  function call(method, path, body, token) { return twice(function () { return callOnce(method, path, body, token); }); }
  function callOnce(method, path, body, token) {
    var base = token ? hostFor(config().api, (Store.subsAccount() || {}).host) : config().api;
    // the name registered at opensubtitles.com, from before the app was called Ellie Pro Player
    var headers = { 'Api-Key': config().key, 'X-User-Agent': 'Ellie Player v' + IPTV.config.version, Accept: '*/*' };
    if (body) headers['Content-Type'] = 'application/json';
    if (token) headers.Authorization = 'Bearer ' + token;
    return within(fetch(base + path, { method: method, headers: headers, credentials: 'omit', body: body ? JSON.stringify(body) : undefined })).then(function (r) {
      return r.text().then(function (t) { var d = null; try { d = JSON.parse(t); } catch (e) { /* not JSON */ } return { status: r.status, ok: r.ok, d: d || {} }; });
    });
  }
  /** Paying members get their own host at sign-in. Only the real service may send us to another one. */
  function hostFor(api, host) {
    var real = /^https:\/\/[\w-]+\.opensubtitles\.com\//;
    return real.test(api) && real.test('https://' + host + '/') ? 'https://' + host + '/api/v1' : api;
  }
  function within(p) {
    return new Promise(function (ok, no) {
      var t = setTimeout(function () { no(fail(T('The subtitle service did not respond. Try again later.'))); }, 12000);
      p.then(function (r) { clearTimeout(t); ok(r); }, function () { clearTimeout(t); no(fail(T('The subtitle service cannot be reached. Check your internet connection.'))); });
    });
  }
  function problem(r) {
    if (r.status === 429) return fail(T('Too many requests. Wait a moment and try again.'));
    return fail(T('The subtitle service reports a problem ({0}).', r.status));
  }

  /** The service answers fastest to sorted, lower-case parameters. */
  function find(params, langs) {
    params.languages = langs.slice().sort().join(',');
    var q = Object.keys(params).filter(function (k) { return params[k]; }).sort().map(function (k) { return k + '=' + encodeURIComponent(String(params[k]).toLowerCase()).replace(/%20/g, '+').replace(/%2C/g, ','); }).join('&');
    return call('GET', '/subtitles?' + q).then(function (r) {
      if (!r.ok) throw problem(r);
      return (r.d.data || []).map(function (x) {
        var a = x.attributes || {}, f = (a.files || [])[0] || {}, m = a.feature_details || {};
        return { id: String(f.file_id || ''), lang: String(a.language || '').toLowerCase(), release: String(a.release || f.file_name || '').replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim(), title: m.parent_title || m.title || '',
          exact: !!a.moviehash_match, ai: !!(a.ai_translated || a.machine_translated), count: (a.download_count || 0) + (a.new_download_count || 0), parts: a.nb_cd || 1 };
      }).filter(function (x) { return x.id && langs.indexOf(x.lang) >= 0 && x.parts === 1; });
    });
  }

  function words(s) { return IPTV.text.norm(s).split(' '); }
  /** Best first: exact file, right title, same kind of release, most used. Two languages take turns, five each, so both are on the first page. */
  function rank(list, name, file, langs) {
    var want = IPTV.text.norm(name), have = {}, seen = {};
    words(file || '').forEach(function (w) { have[w] = 1; });
    list = list.filter(function (x) { return !seen[x.id] && (seen[x.id] = true); });
    list.forEach(function (x) {
      x.score = (x.exact ? 1000 : 0) + (IPTV.text.norm(x.title) === want ? 100 : 0) - (x.ai ? 50 : 0) + Math.min(9, Math.log(x.count + 1));
      if (file) words(x.release).forEach(function (w) { if (have[w]) x.score += 3; });
    });
    list.sort(function (a, b) { return b.score - a.score; });
    var by = langs.map(function (l) { return list.filter(function (x) { return x.lang === l; }); }), out = [];
    while (by.some(function (l) { return l.length; })) by.forEach(function (l) { out = out.concat(l.splice(0, 5)); });
    return out.slice(0, 40);
  }

  var Subs = {
    guess: guess, hashOf: hashOf, fileHash: fileHash, hostFor: hostFor,
    available: function () { return !!config().key; },
    langName: function (l) { return NAMES[l] || l; },
    /** What can be searched for: both main languages together, or one. */
    languages: function () { return [{ id: 'ar,en', name: T('Arabic and English') }].concat(Object.keys(NAMES).map(function (k) { return { id: k, name: NAMES[k] }; })); },

    /** Resolves to {name, results}: the first question that finds something wins, the most exact one first. */
    search: function (v, text) {
      var langs = Store.settings().subsFind.split(','), g = guess(text || v.series || v.name), season = v.season || g.season, episode = v.episode || g.episode, year = v.series ? 0 : v.year || g.year, tries = [];
      function add(p) { if (episode) { p.season_number = season; p.episode_number = episode; } tries.push(p); }
      return Promise.all([
        !text && v.hashUrl ? v.hash = v.hash || fileHash(v.hashUrl).catch(function () { return ''; }) : '',
        !text && v.tmdb ? v.tmdb.catch(function () { return ''; }) : ''
      ]).then(function (r) {
        if (r[0]) tries.push({ moviehash: r[0], query: g.name });
        if (r[1]) add(v.series ? { parent_tmdb_id: r[1] } : { tmdb_id: r[1] });
        if (year && !episode) add({ query: g.name, year: year });
        add({ query: g.name });
        return tries.reduce(function (p, params) {
          return p.then(function (list) { return list.length ? list : find(params, langs); });
        }, Promise.resolve([]));
      }).then(function (list) {
        return { name: text || g.name + (year ? ' ' + year : ''), results: rank(list, g.name, v.hashUrl ? v.name : '', langs) };
      });
    },

    download: function (x) {
      var acc = Store.subsAccount();
      return token().then(function (t) { return call('POST', '/download', { file_id: Number(x.id) }, t); }).then(function (r) {
        if (r.status === 401 && acc && acc.token) {          // the sign-in has ended: once again with a new one
          acc.token = ''; Store.setSubsAccount(acc);
          return token().then(function (t) { return call('POST', '/download', { file_id: Number(x.id) }, t); });
        }
        return r;
      }).then(function (r) {
        if (r.status === 406 || (r.status === 401 && !acc)) {
          if (!acc) throw fail(T('The free downloads of today are used.'), 'signin');
          throw fail(r.d.reset_time ? T('The downloads of your account are used for today. New ones in: {0}', r.d.reset_time) : T('The downloads of your account are used for today.'), 'quota');
        }
        if (!r.ok || !/^https?:\/\//.test(r.d.link || '')) throw problem(r);
        return twice(function () { return within(fetch(DEV_PROXY ? '/proxy?url=' + encodeURIComponent(r.d.link) : r.d.link, { credentials: 'omit' })); });
      }).then(function (r) { if (!r.ok) throw problem(r); return r.text(); }).then(function (text) {
        text = clean(text);
        if (!/\d\s*-->\s*\d/.test(text)) throw fail(T('This subtitle file is damaged.'));
        return { id: 'os' + x.id, lang: x.lang, release: x.release, text: text, online: true };
      });
    },

    /** Sign in with an account of opensubtitles.com. Kept on this TV, because a sign-in ends after a day. */
    login: function (user, pass) {
      return call('POST', '/login', { username: user, password: pass }).then(function (r) {
        if (r.status === 401 || r.status === 400) throw fail(T('Wrong username or password.'), 'login');
        if (!r.ok || !r.d.token) throw problem(r);
        Store.setSubsAccount({ user: user, pass: pass, token: r.d.token, at: Date.now(), host: r.d.base_url || '', perDay: (r.d.user || {}).allowed_downloads || 0 });
        return r.d.token;
      });
    },
    logout: function () {
      var acc = Store.subsAccount();
      if (acc && acc.token) call('DELETE', '/logout', null, acc.token).catch(function () {});
      Store.setSubsAccount(null);
    },
    /** Dialog for the account; done(true) after signing in. */
    signIn: function (text, done) {
      function field(type) { return h('input.focusable', { type: type, autocomplete: 'off', autocapitalize: 'off', spellcheck: 'false', dir: 'ltr' }); }
      var user = field('text'), pass = field('password');
      IPTV.App.dialog({
        title: T('Sign in to OpenSubtitles'), text: text,
        input: h('div.two', null, [h('label', { text: T('Username') }), user, h('label', { text: T('Password') }), pass]),
        onCancel: function () { done(false); },
        buttons: [{ label: T('Sign in'), action: function () {
          if (!user.value.trim() || !pass.value) { u.toast(T('Enter username and password')); done(false); return; }
          u.withLoader(T('Connecting…'), Subs.login(user.value.trim(), pass.value)).then(function () { done(true); }, function (e) { u.toast(u.errText(e), 4000); done(false); });
        } }, { label: T('Cancel'), action: function () { done(false); } }]
      });
    },

    /* ---- kept on the TV, per video: {subs: [{id, lang, release, text}], pick: id, shift: {id: seconds}} ---- */
    saved: function (pid, key) {
      return Cache.get('subs.' + pid + '.' + key).then(function (t) { try { return JSON.parse(t) || null; } catch (e) { return null; } });
    },
    save: function (pid, key, rec) {
      Cache.set('subs.' + pid + '.' + key, JSON.stringify(rec));
      Store.subsKeys(pid, key, KEEP).forEach(function (k) { Cache.del('subs.' + pid + '.' + k); });
    },
    forget: function (pid) { Store.subsKeys(pid, null).forEach(function (k) { Cache.del('subs.' + pid + '.' + k); }); }
  };

  function token() {
    var a = Store.subsAccount();
    if (!a) return Promise.resolve('');
    if (a.token && Date.now() - a.at < 23 * 3600000) return Promise.resolve(a.token);
    return Subs.login(a.user, a.pass).catch(function (e) {
      if (e.code === 'login') { Store.setSubsAccount(null); throw fail(T('Sign in again: the username or password has changed.'), 'signin'); }
      throw e;
    });
  }
  /** SRT as the service sends it -> the same shape as the WebVTT of the PC program. */
  function clean(t) { return String(t).replace(/^\ufeff/, '').replace(/\r\n?/g, '\n').replace(/(\d\d:\d\d:\d\d),(\d)/g, '$1.$2'); }

  IPTV.Subs = Subs;
})();
