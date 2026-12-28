/* Branding in one place. Also change "id"/"title" in appinfo.json and <title> in index.html. */
(function () {
  'use strict';
  var IPTV = window.IPTV = window.IPTV || {};
  IPTV.config = {
    name: 'Ellie Pro Player',
    version: '1.6.0',
    demo: 'https://amgad165.github.io/ellie/test.m3u',   // free test videos behind "Try the demo"
    pcPage: 'amgad165.github.io/ellie',          // where people download Ellie for PC
    // Key of the app from https://www.opensubtitles.com/en/consumers. Empty = no online subtitles in the app.
    subtitles: { key: 'duqb21M0CUfkvhB1knrnHlnRgZjc6Qs6', api: 'https://api.opensubtitles.com/api/v1' },
    contact: 'amgad.mourad18@gmail.com' // support e-mail shown in the privacy policy
  };
})();
