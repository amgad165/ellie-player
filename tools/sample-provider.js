// A small Xtream server for the tests: 20,000 movies, 3,000 series, 6,000 channels.   require('./sample-provider')(port) -> state
'use strict';
module.exports = (port) => {
const http = require('http');
const state = { paths: [], calls: {}, active: 0, down: false, busyUntil: 0 };
const W1 = ['Silent', 'Broken', 'Golden', 'Hidden', 'Last', 'Crimson', 'Frozen', 'Electric', 'Lonely', 'Savage'], W2 = ['River', 'Empire', 'Garden', 'Signal', 'Harbor', 'Mirror', 'Station', 'Kingdom', 'Winter', 'Promise'];
const movies = [], add = (name, more) => movies.push({ stream_id: movies.length + 1, name, stream_icon: '', category_id: String(movies.length % 40 + 1), container_extension: 'mp4', rating: '6.1', added: String(1700000000 + movies.length), num: movies.length + 1, ...more });
[['Spider-Man: Homecoming'], ['The Fast & the Furious'], ['Harry Potter and the Goblet of Fire'], ['Inception'], ['WALL·E'], ['أحمد نوتردام'], ['المؤسسة'], ['Pokémon Heroes'],
  ['Sinners 4K', { rating: '7.5' }], ['Sinners', { rating: '7.5' }], ['The Karate Kid', { rating: '6.5', stream_icon: 'http://localhost:1/a_big.jpg' }], ['The Karate Kid', { rating: '7.2', stream_icon: 'http://localhost:1/b_big.jpg' }]].forEach((x) => add(...x));
while (movies.length < 20000) add(`${W1[movies.length % 10]} ${W2[Math.floor(movies.length / 10) % 10]} ${movies.length}`);
const series = Array.from({ length: 3000 }, (_, i) => ({ series_id: i + 1, name: 'Show ' + (i + 1), cover: '', category_id: '1', rating: '7', last_modified: String(1700000000 + i), plot: 'x'.repeat(200) }));
const live = Array.from({ length: 6000 }, (_, i) => ({ stream_id: i + 1, num: i + 1, name: 'Channel ' + (i + 1), stream_icon: '', category_id: String(i % 60 + 1), tv_archive: i === 60 ? 1 : 0, tv_archive_duration: i === 60 ? '3' : 0 }));
// what channel 61 showed: two programs of today, one of last week, one that is still running (the provider's clock is two hours ahead)
const b64 = (s) => Buffer.from(s).toString('base64'), H = 3600, NOW = () => Math.floor(Date.now() / 1000);
const program = (title, from, to) => ({ title: b64(title), start_timestamp: String(NOW() - from * H), stop_timestamp: String(NOW() - to * H), start: new Date((NOW() - from * H + 2 * H) * 1000).toISOString().slice(0, 19).replace('T', ' ') });
const cats = (n) => Array.from({ length: n }, (_, i) => ({ category_id: String(i + 1), category_name: 'Category ' + (i + 1) }));
const eps = (s) => [1, 2].map((n) => ({ id: s * 10 + n, episode_num: n, title: `Part ${n}`, container_extension: 'mp4', info: { duration: '00:10:00' } }));
const MP4 = 'https://archive.org/download/ElephantsDream/ed_hd.mp4';
const HLS = 'https://demo.unified-streaming.com/k8s/features/stable/video/tears-of-steel/tears-of-steel.ism/.m3u8';
const server = http.createServer((q, r) => {
  const u = new URL(q.url, 'http://x'), a = u.searchParams.get('action') || 'login';
  if (state.down) return q.socket.destroy();
  if (!u.pathname.endsWith('player_api.php')) { state.paths.push(u.pathname); if (Date.now() < state.busyUntil) { r.writeHead(503); return r.end(); } r.writeHead(302, { Location: /^\/(live|timeshift)\//.test(u.pathname) ? HLS : MP4 }); return r.end(); }
  state.calls[a] = (state.calls[a] || 0) + 1;
  const out = { login: { user_info: { auth: 1, status: 'Active', max_connections: '1', active_cons: String(state.active) } }, get_live_categories: cats(60), get_vod_categories: cats(40), get_series_categories: cats(1),
    get_live_streams: live, get_vod_streams: movies, get_series: series, get_vod_info: { info: { plot: 'A story.', tmdb_id: '27205', video: { width: 1920 } }, movie_data: {} },
    get_series_info: { info: { plot: 'A series.' }, episodes: { 1: eps(1), 2: eps(2) } }, get_short_epg: { epg_listings: [] }, get_simple_data_table: { epg_listings: [program('Old match', 200, 199), program('Morning film', 5, 3.5), program('نشرة الأخبار', 3, 2), program('On now', 1, -1)] } }[a];
  r.writeHead(200, { 'Content-Type': 'application/json' }); r.end(JSON.stringify(out));
}).listen(port);
state.close = () => server.close();
return state;
};
