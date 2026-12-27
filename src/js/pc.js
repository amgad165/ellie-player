/* "My PC": talks to Ellie for PC (pc/Server.cs), the small Windows program that shares video folders.
 *
 * Finding the PC: the TV asks every address of its own home network whether the program answers there.
 * Pairing: the user types the 6-digit code shown by the program; the TV gets a token and keeps it.
 * If the PC later gets another address, it is found again by its id. */
(function () {
  'use strict';
  var IPTV = window.IPTV, T = IPTV.t, u = IPTV.util, Store = IPTV.Store;
  var PORT = 47810, PARALLEL = 40, PROBE_MS = 1500;
  var lib = null, libAt = 0, byId = {}, okAt = 0;

  function err(msg, code) { var e = new Error(msg); e.userMessage = msg; e.code = code; return e; }
  function offline() { return err(T('Check that the PC is on, that Ellie for PC is running, and that the PC and the TV are on the same network.'), 'offline'); }
  function withPort(a) { return a.indexOf(':') < 0 ? a + ':' + PORT : a; }

  /** XMLHttpRequest because older TVs cannot cancel a fetch(). */
  function get(address, path, ms) {
    return new Promise(function (resolve, reject) {
      var x = new XMLHttpRequest();
      x.open('GET', 'http://' + address + '/ellie/' + path);
      x.timeout = ms || 8000;
      x.onload = function () {
        if (x.status === 200) { resolve(x.responseText); return; }
        if (x.status === 401) reject(err(T('This TV was disconnected on the PC. Connect it again with a new code.'), 'unpaired'));
        else if (x.status === 403) reject(err(T('That code is not right. Check the code shown on your PC.'), 'code'));
        else if (x.status === 429) reject(err(T('Too many wrong codes. Wait 30 seconds, then use the new code shown on your PC.'), 'code'));
        else reject(err(T('Your PC answered with an error ({0}).', x.status)));
      };
      x.onerror = x.ontimeout = function () { reject(offline()); };
      x.send();
    });
  }
  function getJSON(address, path, ms) { return get(address, path, ms).then(function (t) { return JSON.parse(t); }); }

  function probe(address, ms) {
    address = withPort(address);
    return getJSON(address, 'info', ms || PROBE_MS).then(function (i) {
      if (!i || i.app !== 'ellie-for-pc') throw offline();
      return { id: i.id, name: i.name, address: address };
    });
  }

  /** Own network addresses of the TV: [{ip, mask}]. Empty when the TV does not tell. */
  function ownAddresses() {
    return new Promise(function (resolve) {
      var Bridge = window.WebOSServiceBridge || window.PalmServiceBridge;
      if (!Bridge) { resolve([]); return; }
      var b = new Bridge(), t = setTimeout(function () { resolve([]); }, 3000);
      b.onservicecallback = function (msg) {
        clearTimeout(t);
        var r = {}; try { r = JSON.parse(msg); } catch (e) {}
        resolve([r.wired, r.wifi].filter(function (n) { return n && /^\d+\.\d+\.\d+\.\d+$/.test(n.ipAddress || ''); })
          .map(function (n) { return { ip: n.ipAddress, mask: n.netmask || '255.255.255.0' }; }));
      };
      b.call('luna://com.palm.connectionmanager/getStatus', '{}');
    });
  }

  function toNum(ip) { return ip.split('.').reduce(function (a, x) { return a * 256 + Number(x); }, 0); }
  function toIp(n) { return [n / 16777216, n / 65536, n / 256, n].map(function (x) { return Math.floor(x) % 256; }).join('.'); }

  /** Every address of the network, nearest first; at most 1022 so a large office network does not take minutes. */
  function neighbours(ip, mask) {
    var size = Math.min(1024, Math.max(4, 4294967296 - toNum(mask))), me = toNum(ip), base = Math.floor(me / size) * size, out = [];
    for (var n = base + 1; n < base + size - 1; n++) if (n !== me) out.push(n);
    out.sort(function (a, b) { return Math.abs(a - me) - Math.abs(b - me); });
    return out.map(toIp);
  }

  /** Look for PCs. onFound(info) for each; returns {done: Promise<found[]>, cancel()} */
  function scan(onFound, wantedId) {
    var found = [], stopped = false;
    var done = ownAddresses().then(function (own) {
      var hosts = PC.extraHosts.slice();
      own.forEach(function (o) { hosts = hosts.concat(neighbours(o.ip, o.mask)); });
      return new Promise(function (resolve) {
        var next = 0, active = 0;
        function more() {
          if (stopped || (next >= hosts.length && !active)) { stopped = true; resolve(found); return; }
          while (active < PARALLEL && next < hosts.length) {
            active++;
            probe(hosts[next++]).then(function (i) {
              if (stopped || found.some(function (f) { return f.id === i.id; })) return;
              found.push(i); if (onFound) onFound(i);
              if (wantedId === i.id) stopped = true;
            }).catch(function () {}).then(function () { active--; if (!stopped || !active) more(); else resolve(found); });
          }
        }
        more();
      });
    });
    return { done: done, cancel: function () { stopped = true; } };
  }

  var PC = {
    extraHosts: /^(localhost|127\.0\.0\.1)$/.test(location.hostname) ? ['127.0.0.1'] : [],   // desktop development
    link: function () { return Store.pc(); },
    scan: scan,
    probe: probe,
    _neighbours: neighbours, _forget: function () { okAt = 0; },   // for the tests

    pair: function (info, code) {
      return getJSON(info.address, 'pair?code=' + encodeURIComponent(code) + '&name=' + encodeURIComponent('LG TV')).then(function (r) {
        Store.setPc({ id: info.id, name: info.name, address: info.address, token: r.token });
        lib = null; okAt = Date.now();
      });
    },
    unlink: function () { Store.setPc(null); lib = null; byId = {}; },

    /** Make sure the PC answers; when it moved to another address, find it again. */
    connect: function () {
      var l = Store.pc();
      if (!l) return Promise.reject(err(T('No PC is connected.'), 'unpaired'));
      if (Date.now() - okAt < 60000) return Promise.resolve(l);
      function found(i) { okAt = Date.now(); if (i.address !== l.address || i.name !== l.name) { l.address = i.address; l.name = i.name; Store.setPc(l); } return l; }
      return probe(l.address, 4000).then(function (i) { if (i.id !== l.id) throw offline(); return found(i); }).catch(function () {
        okAt = 0;
        return scan(null, l.id).done.then(function (list) {
          var same = list.filter(function (i) { return i.id === l.id; })[0];
          if (!same) throw offline();
          return found(same);
        });
      });
    },

    /** {folders:[{id,name}], videos:[item], scanning} */
    library: function (maxAge) {
      if (lib && Date.now() - libAt < (maxAge || 0)) return Promise.resolve(lib);
      return PC.connect().then(function (l) { return getJSON(l.address, 'library?t=' + l.token, 20000); }).then(function (d) {
        byId = {};
        d.videos.forEach(function (v) { v.type = 'pc'; v.img = PC.thumb(v.id); byId[v.id] = v; });
        lib = d; libAt = Date.now();
        return d;
      });
    },

    url: function (kind, id, ext) { var l = Store.pc(); return l ? 'http://' + l.address + '/ellie/' + kind + '/' + id + '.' + ext + '?t=' + l.token : ''; },
    /** Picture of a video at a time, for the timeline; '' with an older Ellie for PC. */
    frame: function (id, at) { return Store.pc() && (!lib || lib.frames) ? PC.url('frame', id, 'jpg') + '&at=' + at : ''; },
    /** [{type: 'video'|'audio'|'text', format, lang, name}] */
    tracks: function (id) { var l = Store.pc(); return l ? getJSON(l.address, 'details/' + id + '.json?t=' + l.token).then(function (d) { return d.tracks || []; }) : Promise.reject(offline()); },
    thumb: function (id) { return PC.url('thumb', id, 'jpg'); }
  };

  /** Same shape as the sources in api.js, for the player. */
  PC.source = {
    pc: true,
    streamUrl: function (item) { return PC.url('video', item.id, item.ext || 'mp4'); },
    shortEpg: function () { return Promise.resolve([]); },
    diagnose: function () { okAt = 0; var l = Store.pc(); return l ? probe(l.address, 4000).then(function () { return get(l.address, 'library?t=' + l.token, 8000); }).then(function () { return null; }) : Promise.reject(offline()); },
    /** [{id, label, lang}] of a video; also right for items that come from the history. */
    subtitles: function (item) {
      if (item.subs) return Promise.resolve(item.subs);
      return PC.library(600000).then(function () { return (byId[item.id] || {}).subs || []; }, function () { return []; });
    },
    subtitleText: function (s) { var l = Store.pc(); return get(l.address, 'sub/' + s.id + '.vtt?t=' + l.token); }
  };

  /** For people who use only their PC and no playlist. */
  PC.emptySource = function () {
    function none() { return Promise.resolve([]); }
    return { login: function () { return Promise.resolve({}); }, categories: none, streams: none, shortEpg: none,
      vodInfo: function () { return Promise.resolve({}); }, seriesInfo: function () { return Promise.resolve({ info: {}, seasons: [] }); } };
  };

  IPTV.PC = PC;
})();
