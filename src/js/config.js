/* Branding in one place. Also change "id"/"title" in appinfo.json and <title> in index.html. */
(function () {
  'use strict';
  var IPTV = window.IPTV = window.IPTV || {};
  IPTV.config = {
    name: 'Ellie Player',
    version: '1.0.2',
    demo: 'https://amgad165.github.io/ellie/test.m3u',   // free test videos behind "Try the demo"
    pcPage: 'amgad165.github.io/ellie',          // where people download Ellie for PC
    contact: 'amgad.mourad18@gmail.com' // support e-mail shown in the privacy policy
  };
})();
