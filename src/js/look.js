/* Appearance: the color theme and the layout. Loaded in <head>, so the first picture already has the right colors.
 * Themes are lists of CSS variables in css/app.css ([data-theme=...]); layouts are read by screens.js and home.js. */
(function () {
  'use strict';
  var IPTV = window.IPTV, T = IPTV.t, root = document.documentElement;

  function saved() { try { return JSON.parse(localStorage.getItem('iptvp.settings')) || {}; } catch (e) { return {}; } }
  function known(list, id) { return list.some(function (x) { return x.id === id; }) ? id : list[0].id; }

  var Look = {
    themes: [{ id: 'midnight', name: T('Midnight blue') }, { id: 'pink', name: T('Pink') }, { id: 'purple', name: T('Purple') }, { id: 'green', name: T('Green') },
      { id: 'red', name: T('Warm red') }, { id: 'black', name: T('Pure black') }, { id: 'christmas', name: T('Christmas') }],
    layouts: [{ id: 'cinema', name: T('Cinema'), text: T('Large pictures and rows of posters. Best for movies and series.') },
      { id: 'classic', name: T('Classic'), text: T('Menu at the side and lists of names. Best for large playlists.') },
      { id: 'simple', name: T('Simple'), text: T('A few big buttons and large text. Best for parents and children.') }],

    /** The Christmas of a day: December 20 to January 7 (Christmas in Egypt) gives the year it began in, other days 0. */
    season: function (d) {
      d = d || new Date();
      var m = d.getMonth(), day = d.getDate();
      return m === 11 && day >= 20 ? d.getFullYear() : m === 0 && day <= 7 ? d.getFullYear() - 1 : 0;
    },
    /** At Christmas its theme is used by itself, unless the user picked another color this Christmas. */
    theme: function (d) {
      var s = saved(), x = Look.season(d);
      return x && s.xmasSkip !== x ? 'christmas' : known(Look.themes, s.theme);
    },
    setTheme: function (id) {
      var x = Look.season();
      if (x) IPTV.Store.setSetting('xmasSkip', id === 'christmas' ? 0 : x);
      if (!x || id !== 'christmas') IPTV.Store.setSetting('theme', id);       // at Christmas the own color stays saved for afterwards
      Look.apply();
    },
    setLayout: function (id) { IPTV.Store.setSetting('layout', id); Look.apply(); },

    apply: function () {
      var t = Look.theme();
      if (root.getAttribute('data-theme') !== t) root.setAttribute('data-theme', t);
      Look.layout = known(Look.layouts, saved().layout);
      if (root.getAttribute('data-layout') !== Look.layout) root.setAttribute('data-layout', Look.layout);
    },

    /** The logo in the colors of the theme. */
    logo: function () {
      return '<path class="logo-play" d="M162 142L267.1 186.17A15 15 0 0 1 267.1 213.83L162 258Z"/><path fill="#ffffff" d="M94 110A36 36 0 0 1 130 74L270 74A28 28 0 0 1 298 102L298 102A28 28 0 0 1 270 130L178 130A16 16 0 0 0 162 146L162 254A16 16 0 0 0 178 270L270 270A28 28 0 0 1 298 298L298 298A28 28 0 0 1 270 326L130 326A36 36 0 0 1 94 290Z"/>';
    },
    /** A string of lights along the top edge at Christmas. It stands still: moving things cost speed on a TV. */
    lights: function () {
      var wire = 'M0 6', bulbs = '', colors = ['#ff5a52', '#ffd166', '#5fd38d', '#fff4dc'], n = 0, W = 240;
      for (var x = 0; x < 1920; x += W) {
        wire += 'Q' + (x + W / 2) + ' 40 ' + (x + W) + ' 6';
        for (var i = 1; i < 5; i++) {
          var t = i / 5, bx = x + W * t, by = 6 * (1 - t) * (1 - t) + 80 * t * (1 - t) + 6 * t * t, c = colors[n++ % 4];
          bulbs += '<rect x="' + (bx - 4) + '" y="' + (by - 1) + '" width="8" height="7" rx="2" fill="#3c4a40"/><ellipse cx="' + bx + '" cy="' + (by + 14) + '" rx="7" ry="10" fill="' + c + '"/>';
        }
      }
      return '<svg width="1920" height="52" viewBox="0 0 1920 52" aria-hidden="true"><path d="' + wire + '" fill="none" stroke="#3c4a40" stroke-width="3"/>' + bulbs + '</svg>';
    }
  };
  IPTV.look = Look;
  Look.apply();
})();
