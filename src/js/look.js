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

    /** The logo: three ribbons and a play button on a 400 x 400 square. Its colors are the same in every theme. Icons: tools/make-icons.js. */
    logo: function () {
      return '<rect x="100" y="72" width="58" height="256" rx="29" fill="#ffb0c9"/><rect x="100" y="72" width="200" height="58" rx="29" fill="#ff4f8b"/>' +
        '<rect x="100" y="270" width="200" height="58" rx="29" fill="#8a1550"/><path fill="#ff4f8b" stroke="#ff4f8b" stroke-width="24" stroke-linejoin="round" d="M190 170L286 200L190 230Z"/>';
    },
    /** The same logo in parts that the loading screen moves (#loader-logo in app.css). HTML boxes: the TV's graphics chip moves them, SVG parts would need the processor. */
    movingLogo: function () {
      return '<b class="spine"></b><b class="top"></b><b class="bottom"></b><b class="play"><svg width="240" height="240" viewBox="0 0 400 400" aria-hidden="true">' +
        '<path fill="#ff4f8b" stroke="#ff4f8b" stroke-width="24" stroke-linejoin="round" d="M190 170L286 200L190 230Z"/></svg></b>';
    }
  };
  IPTV.look = Look;
  Look.apply();
})();
