/* Content sources. Both expose the same interface so the UI doesn't care which one is used:
 *   login()               -> Promise<{status, expires: Date|null, maxConn, activeConn}>
 *   categories(type)      -> Promise<[{id, name}]>          type: 'live' | 'vod' | 'series'
 *   streams(type)         -> Promise<[item]>                 item: {type,id,name,img,cat,num,...}
 *   vodInfo(item)         -> Promise<{plot, genre, year, rating, duration, cover, backdrop, ext}>
 *   seriesInfo(item)      -> Promise<{info, seasons:[{num, episodes:[ep]}]}>
 *   streamUrl(item, alt)  -> string    (alt=true gives the fallback container for live)
 *   episodeUrl(ep)        -> string
 *   shortEpg(item)        -> Promise<[{title, desc, start: Date, end: Date}]>
 * The app ships no content: every URL comes from the server the user entered.
 */
(function () {
  'use strict';
  var IPTV = window.IPTV, T = IPTV.t;
  var TIMEOUT = 25000;

  function httpError(msg) { var e = new Error(msg); e.userMessage = msg; return e; }

  // Desktop development only: browsers block cross-origin API calls, so tools/dev-server.js
  // offers a /proxy endpoint. On the TV the app runs from file:// and calls servers directly.
  var DEV_PROXY = location.protocol === 'http:' && /^(localhost|127\.0\.0\.1)$/.test(location.hostname);

  function fetchWithTimeout(url) {
    if (DEV_PROXY) url = '/proxy?url=' + encodeURIComponent(url);
    return new Promise(function (resolve, reject) {
      var done = false;
      var t = setTimeout(function () {
        if (!done) { done = true; reject(httpError(T('The server did not respond in time.'))); }
      }, TIMEOUT);
      fetch(url, { credentials: 'omit' }).then(function (r) {
        if (done) return; done = true; clearTimeout(t); resolve(r);
      }, function () {
        if (done) return; done = true; clearTimeout(t);
        reject(httpError(T('Cannot reach the server. Check the address and your internet connection.')));
      });
    });
  }

  function getJSON(url) {
    return fetchWithTimeout(url).then(function (r) {
      if (r.status === 401 || r.status === 403) throw httpError(T('Wrong username or password, or the subscription has expired.'));
      if (!r.ok) throw httpError(T('Server error ({0}).', r.status));
      return r.text();
    }).then(function (txt) {
      if (!txt) return null;
      try { return JSON.parse(txt); } catch (e) {
        throw httpError(T('This address answered with a web page, not an IPTV server. Use the exact server address from your provider (it often has a port, e.g. http://server.com:8080).'));
      }
    });
  }

  function normalizeServer(s) {
    s = String(s || '').trim();
    if (!/^https?:\/\//i.test(s)) s = 'http://' + s;
    s = s.replace(/\/+(player_api\.php|get\.php).*$/i, '').replace(/\/+$/, '');
    return s;
  }

  function arr(x) { return Array.isArray(x) ? x : (x && typeof x === 'object' ? Object.keys(x).map(function (k) { return x[k]; }) : []); }
  function quality(v) { var w = (v && Number(v.width)) || 0; return w > 2600 ? '4K' : w > 1700 ? 'Full HD' : w > 1200 ? 'HD' : ''; }
  function num(x) { var n = parseFloat(x); return isFinite(n) ? n : null; }

  /* ===================== Xtream Codes ===================== */
  function Xtream(profile) {
    this.base = normalizeServer(profile.server);
    this.user = encodeURIComponent(profile.username || '');
    this.pass = encodeURIComponent(profile.password || '');
    this.cache = {};
  }

  Xtream.prototype.api = function (action, params) {
    var url = this.base + '/player_api.php?username=' + this.user + '&password=' + this.pass;
    if (action) url += '&action=' + action;
    if (params) Object.keys(params).forEach(function (k) { url += '&' + k + '=' + encodeURIComponent(params[k]); });
    return getJSON(url);
  };

  Xtream.prototype.login = function () {
    return this.api().then(function (d) {
      if (!d || !d.user_info) throw httpError(T('This does not look like an Xtream Codes server.'));
      var u = d.user_info;
      if (String(u.auth) !== '1') throw httpError(T('Wrong username or password.'));
      var exp = u.exp_date && u.exp_date !== 'null' ? new Date(Number(u.exp_date) * 1000) : null;
      if (u.status && u.status !== 'Active') throw httpError(exp ? T('Subscription status: {0} (expires {1})', T(u.status), IPTV.util.fmtDate(exp)) : T('Subscription status: {0}', T(u.status)));
      return { status: u.status || 'Active', expires: exp, maxConn: u.max_connections, activeConn: u.active_cons };
    });
  };

  /** Fresh account state, used to explain why a stream failed. */
  Xtream.prototype.diagnose = Xtream.prototype.login;

  var CAT_ACTION = { live: 'get_live_categories', vod: 'get_vod_categories', series: 'get_series_categories' };
  var STREAM_ACTION = { live: 'get_live_streams', vod: 'get_vod_streams', series: 'get_series' };

  Xtream.prototype.categories = function (type) {
    var key = 'cat.' + type, self = this;
    if (!this.cache[key]) {
      this.cache[key] = this.api(CAT_ACTION[type]).then(function (d) {
        return arr(d).map(function (c) { return { id: String(c.category_id), name: c.category_name || 'Unnamed' }; });
      });
      this.cache[key].catch(function () { delete self.cache[key]; });
    }
    return this.cache[key];
  };

  Xtream.prototype.streams = function (type) {
    var key = 'str.' + type, self = this;
    if (!this.cache[key]) {
      this.cache[key] = this.api(STREAM_ACTION[type]).then(function (d) {
        return arr(d).map(function (s) {
          if (type === 'series') {
            return { type: 'series', id: s.series_id, name: s.name || '', img: s.cover, cat: String(s.category_id),
              rating: num(s.rating), year: String(s.releaseDate || s.release_date || '').slice(0, 4), added: Number(s.last_modified) || 0 };
          }
          return { type: type, id: s.stream_id, name: s.name || '', img: s.stream_icon, cat: String(s.category_id),
            num: s.num, rating: num(s.rating), ext: s.container_extension, epg: s.epg_channel_id, arch: type === 'live' && Number(s.tv_archive) === 1 ? Number(s.tv_archive_duration) || 1 : 0, added: type === 'vod' ? Number(s.added) || 0 : 0 };
        });
      });
      this.cache[key].catch(function () { delete self.cache[key]; });
    }
    return this.cache[key];
  };

  /** Drop a raw list: library.js keeps the prepared one. */
  Xtream.prototype.forget = function (type) { delete this.cache['str.' + type]; delete this.cache['cat.' + type]; };

  Xtream.prototype.vodInfo = function (item) {
    return this.api('get_vod_info', { vod_id: item.id }).then(function (d) {
      var i = (d && d.info) || {}, m = (d && d.movie_data) || {};
      var bd = Array.isArray(i.backdrop_path) ? i.backdrop_path[0] : i.backdrop_path;
      return { plot: i.plot || i.description || '', genre: i.genre || '', year: i.releasedate || i.release_date || '',
        rating: num(i.rating), duration: i.duration || '', cover: i.movie_image || i.cover_big || item.img,
        backdrop: bd, ext: m.container_extension || item.ext || 'mp4', director: i.director, cast: i.cast || i.actors, quality: quality(i.video), tmdb: num(i.tmdb_id) || 0 };
    });
  };

  Xtream.prototype.seriesInfo = function (item) {
    return this.api('get_series_info', { series_id: item.id }).then(function (d) {
      d = d || {};
      var info = d.info || {};
      var bd = Array.isArray(info.backdrop_path) ? info.backdrop_path[0] : info.backdrop_path;
      var eps = d.episodes || {};
      var seasons = Object.keys(eps).map(function (sn) {
        return {
          num: Number(sn),
          episodes: arr(eps[sn]).map(function (e) {
            var ei = e.info || {};
            return { id: e.id, num: Number(e.episode_num), season: Number(sn), title: e.title || T('Episode {0}', e.episode_num),
              ext: e.container_extension || 'mp4', plot: ei.plot || '', img: ei.movie_image, duration: ei.duration || '' };
          }).sort(function (a, b) { return a.num - b.num; })
        };
      }).sort(function (a, b) { return a.num - b.num; });
      return { info: { plot: info.plot || '', genre: info.genre || '', year: info.releaseDate || info.release_date || '',
        rating: num(info.rating), cover: info.cover || item.img, backdrop: bd, cast: info.cast, tmdb: num(info.tmdb || info.tmdb_id) || 0 }, seasons: seasons };
    });
  };

  Xtream.prototype.streamUrl = function (item, alt) {
    if (item.type === 'past') return this.base + '/timeshift/' + this.user + '/' + this.pass + '/' + item.past + '/' + item.ch.id + (alt ? '.ts' : '.m3u8');
    var p = this.base + '/' + (item.type === 'live' ? 'live' : 'movie') + '/' + this.user + '/' + this.pass + '/' + item.id;
    if (item.type === 'live') {
      var fmt = IPTV.Store.settings().liveFormat;
      if (alt) fmt = fmt === 'ts' ? 'm3u8' : 'ts';
      return p + '.' + fmt;
    }
    return p + '.' + (item.ext || 'mp4');
  };

  Xtream.prototype.episodeUrl = function (ep) {
    return this.base + '/series/' + this.user + '/' + this.pass + '/' + ep.id + '.' + (ep.ext || 'mp4');
  };

  Xtream.prototype.shortEpg = function (item, limit) {
    return this.api('get_short_epg', { stream_id: item.id, limit: limit || 5 }).then(function (d) {
      return arr(d && d.epg_listings).map(function (e) {
        return { title: IPTV.util.b64(e.title), desc: IPTV.util.b64(e.description), start: new Date(Number(e.start_timestamp) * 1000), end: new Date(Number(e.stop_timestamp) * 1000) };
      }).filter(function (e) { return e.end > new Date(); });
    }).catch(function () { return []; });
  };

  /** Programs of the past days that the provider kept, newest first. "past" is all streamUrl needs: minutes/start, in the provider's own time. */
  Xtream.prototype.archive = function (ch) {
    return this.api('get_simple_data_table', { stream_id: ch.id }).then(function (d) {
      var now = Date.now(), from = now - ch.arch * 86400000;
      return arr(d && d.epg_listings).map(function (e) {
        var a = Number(e.start_timestamp) * 1000, b = Number(e.stop_timestamp) * 1000, own = /^(\d{4}-\d\d-\d\d) (\d\d):(\d\d)/.exec(e.start || '');
        return { type: 'past', id: ch.id + '@' + a, ch: ch, title: IPTV.util.b64(e.title), start: new Date(a), end: new Date(b),
          past: own && Math.ceil((b - a) / 60000) + '/' + own[1] + ':' + own[2] + '-' + own[3] };
      }).filter(function (p) { return p.past && p.end <= now && p.start >= from && p.end > p.start; }).sort(function (x, y) { return y.start - x.start; });
    });
  };

  /* ===================== M3U playlist ===================== */
  function M3U(profile) {
    this.url = String(profile.url || '').trim();
    this.data = null;
  }

  function attr(line, name) {
    var m = line.match(new RegExp(name + '="([^"]*)"', 'i'));
    return m ? m[1] : '';
  }

  /** Stable id from the URL, so favorites and resume points survive playlist changes. */
  function hash(s) {
    var a = 5381, b = 52711;
    for (var i = 0; i < s.length; i++) { var c = s.charCodeAt(i); a = (a * 33 ^ c) >>> 0; b = (b * 31 + c) >>> 0; }
    return a.toString(36) + b.toString(36);
  }

  /** Parse an extended M3U into {live, vod, series} item lists. */
  function parseM3U(text) {
    var out = { live: [], vod: [], series: [] };
    var lines = text.split(/\r?\n/);
    var cur = null;
    for (var i = 0; i < lines.length; i++) {
      var line = lines[i].trim();
      if (!line) continue;
      if (line.indexOf('#EXTINF') === 0) {
        var comma = line.lastIndexOf('",');
        var name = comma >= 0 ? line.slice(comma + 2) : line.slice(line.indexOf(',') + 1);
        cur = { name: (attr(line, 'tvg-name') || name).trim(), img: attr(line, 'tvg-logo'), group: attr(line, 'group-title') || 'Other', epg: attr(line, 'tvg-id') };
      } else if (line.charAt(0) !== '#' && cur) {
        var type = /\/series\//i.test(line) ? 'series'
          : (/\/movie\//i.test(line) || /\.(mp4|mkv|avi|mov|m4v)(\?|$)/i.test(line) ? 'vod' : 'live');
        out[type].push({ type: type === 'series' ? 'vod' : type, kind: type, id: 'm' + hash(line), name: cur.name, img: cur.img,
          cat: cur.group, url: line, epg: cur.epg, num: type === 'live' ? out.live.length + 1 : undefined });
        cur = null;
      }
    }
    return out;
  }

  M3U.prototype.load = function () {
    var self = this;
    if (this.data) return Promise.resolve(this.data);
    if (!/^https?:\/\//i.test(this.url)) return Promise.reject(httpError(T('The playlist link must start with http:// or https://')));
    return fetchWithTimeout(this.url).then(function (r) {
      if (!r.ok) throw httpError(T('Could not download the playlist ({0}).', r.status));
      return r.text();
    }).then(function (txt) {
      if (txt.indexOf('#EXTINF') < 0) throw httpError(T('This link is not a valid M3U playlist.'));
      self.data = parseM3U(txt);
      return self.data;
    });
  };

  M3U.prototype.login = function () {
    return this.load().then(function (d) {
      return { expires: null, counts: { live: d.live.length, vod: d.vod.length, series: d.series.length } };
    });
  };
  M3U.prototype.categories = function (type) {
    return this.load().then(function (d) {
      var seen = {}, cats = [];
      d[type].forEach(function (it) { if (!seen[it.cat]) { seen[it.cat] = 1; cats.push({ id: it.cat, name: it.cat }); } });
      return cats;
    });
  };
  M3U.prototype.streams = function (type) { return this.load().then(function (d) { return d[type]; }); };
  M3U.prototype.vodInfo = function (item) { return Promise.resolve({ plot: '', cover: item.img, ext: '' }); };
  M3U.prototype.seriesInfo = function () { return Promise.resolve({ info: {}, seasons: [] }); };
  M3U.prototype.streamUrl = function (item, alt) {
    if (alt && item.type === 'live' && /\.m3u8(\?|$)/i.test(item.url)) return item.url.replace(/\.m3u8(\?|$)/i, '.ts$1');
    if (alt && item.type === 'live' && /\.ts(\?|$)/i.test(item.url)) return item.url.replace(/\.ts(\?|$)/i, '.m3u8$1');
    return item.url;
  };
  M3U.prototype.episodeUrl = function (ep) { return ep.url; };
  M3U.prototype.shortEpg = function () { return Promise.resolve([]); };

  IPTV.createSource = function (profile) {
    if (profile.type === 'pc') return IPTV.PC.emptySource();
    return profile.type === 'm3u' ? new M3U(profile) : new Xtream(profile);
  };
  IPTV.normalizeServer = normalizeServer;
  IPTV.parseM3U = parseM3U;
})();
