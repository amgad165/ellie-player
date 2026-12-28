// Draws the pictures of the Christmas theme into src/xmas (tree.webp is painted in Chrome).   node tools/make-xmas.js
// They are still pictures on purpose: anything that moves keeps a TV busy all the time.
'use strict';
const fs = require('fs'), path = require('path'), OUT = path.join(__dirname, '..', 'src', 'xmas'), GOLD = '#e6bf78';
const save = (name, data) => { fs.writeFileSync(path.join(OUT, name), data); console.log(name, Math.round(data.length / 1024) + ' KB'); };
const svg = (x, y, w, h, body) => '<svg xmlns="http://www.w3.org/2000/svg" width="' + w + '" height="' + h + '" viewBox="' + [x, y, w, h].join(' ') + '">' + body + '</svg>\n';

const star = (x, y, r) => { let d = ''; for (let i = 0; i < 8; i++) { const q = i % 2 ? r * 0.3 : r, a = -Math.PI / 2 + i * Math.PI / 4; d += (i ? 'L' : 'M') + (x + q * Math.cos(a)).toFixed(1) + ' ' + (y + q * Math.sin(a)).toFixed(1); } return '<path d="' + d + 'Z" fill="' + GOLD + '"/>'; };
const ball = (x, y, r) => '<rect x="' + (x - 3) + '" y="' + (y - r - 5) + '" width="6" height="6" rx="1.5" fill="' + GOLD + '"/><circle cx="' + x + '" cy="' + y + '" r="' + r + '" fill="#a3262f"/>' +
  '<path d="M' + (x - r * 0.55).toFixed(1) + ' ' + (y - r * 0.25).toFixed(1) + 'A' + (r * 0.62).toFixed(1) + ' ' + (r * 0.62).toFixed(1) + ' 0 0 1 ' + (x - r * 0.1).toFixed(1) + ' ' + (y - r * 0.6).toFixed(1) + '" fill="none" stroke="#fff" stroke-opacity=".55" stroke-width="2" stroke-linecap="round"/>';
const flake = (x, y, r) => { let d = ''; for (let i = 0; i < 6; i++) { const a = i * Math.PI / 3 + Math.PI / 6, p = (q, b) => (x + q * Math.cos(b)).toFixed(1) + ' ' + (y + q * Math.sin(b)).toFixed(1); d += 'M' + x + ' ' + y + 'L' + p(r, a) + 'M' + p(r * 0.58, a) + 'L' + p(r * 0.86, a + 0.38) + 'M' + p(r * 0.58, a) + 'L' + p(r * 0.86, a - 0.38); } return '<path d="' + d + '" fill="none" stroke="#fff4df" stroke-width="2" stroke-linecap="round"/>'; };
const hang = (list) => list.map(([draw, x, y, r]) => '<path d="M' + x + ' 0V' + (y - r - (draw === ball ? 4 : 0)) + '" stroke="' + GOLD + '" stroke-opacity=".5" stroke-width="1.5"/>' + draw(x, y, r)).join('');
let seed = 11;
const rnd = (a, b) => { seed = seed * 16807 % 2147483647; return a + (b - a) * seed / 2147483647; };
const snow = (n, x0, x1, y0, y1, free) => { let o = ''; for (let i = 0; i < n;) { const x = rnd(x0, x1), y = rnd(y0, y1); if (free && !free(x, y)) continue; i++; o += '<circle cx="' + x.toFixed(0) + '" cy="' + y.toFixed(0) + '" r="' + rnd(1.6, 4.2).toFixed(1) + '" fill-opacity="' + rnd(0.25, 0.75).toFixed(2) + '"/>'; } return '<g fill="#fff">' + o + '</g>'; };

/* eslint-disable */
/* Runs in the page. Returns the tree on a transparent background, 720 x 914. */
function paint(){var W=720,H=914,cx=360,c=document.createElement('canvas');c.width=W;c.height=H;var g=c.getContext('2d'),sd=7;
function R(a,b){sd=(sd*16807)%2147483647;return a+(b-a)*(sd/2147483647)}
function glow(x,y,r,col,a){var q=g.createRadialGradient(x,y,0,x,y,r);q.addColorStop(0,'rgba('+col+','+a+')');q.addColorStop(1,'rgba('+col+',0)');g.fillStyle=q;g.beginPath();g.arc(x,y,r,0,7);g.fill()}
g.lineCap='round';
var tr=g.createLinearGradient(cx-26,0,cx+26,0);tr.addColorStop(0,'#2c1a10');tr.addColorStop(.45,'#6a4327');tr.addColorStop(1,'#23140c');g.fillStyle=tr;g.fillRect(cx-24,800,48,88);
function bough(x0,y0,x1,y1,L,sh){var mx=(x0+x1)/2,my=Math.min(y0,y1)+Math.abs(y1-y0)*.38,n=Math.max(10,Math.hypot(x1-x0,y1-y0)/3.2);
 for(var i=0;i<=n;i++){var s=i/n,q=1-s,x=q*q*x0+2*q*s*mx+s*s*x1,y=q*q*y0+2*q*s*my+s*s*y1,dx=2*q*(mx-x0)+2*s*(x1-mx),dy=2*q*(my-y0)+2*s*(y1-my),a=Math.atan2(dy,dx);
  for(var k=-1;k<2;k++){var b=a+k*R(.45,.95)+R(-.12,.12),l=L*R(.65,1.1)*(1-s*.35);g.strokeStyle='hsl('+R(142,160)+','+R(34,48)+'%,'+(sh+s*17+R(-3,5))+'%)';g.lineWidth=R(1.3,2.5);g.beginPath();g.moveTo(x,y);g.lineTo(x+Math.cos(b)*l,y+Math.sin(b)*l+l*.12);g.stroke()}
  if(s>.7&&R(0,1)<.75*Math.abs(Math.cos(a))-.12){g.strokeStyle='rgba(240,247,252,'+R(.4,.8)+')';g.lineWidth=R(3,6.5)*(1.3-s*.6);g.beginPath();g.moveTo(x-Math.cos(a)*4,y-Math.sin(a)*2-3);g.lineTo(x+Math.cos(a)*R(1,5),y+Math.sin(a)*R(1,4)-3);g.stroke()}}}
var N=12,rows=[];for(var r=0;r<N;r++){var t=r/(N-1);rows.push({y:112+t*650,hw:34+278*Math.pow(t,.92),t:t})}
for(r=N-1;r>=0;r--){var o=rows[r],m=Math.round(7+o.t*14),e=[];
 for(var i=0;i<m;i++)e.push(-1+2*i/(m-1));e.sort(function(a,b){return Math.abs(b)-Math.abs(a)});
 e.forEach(function(u){var hw=o.hw*R(.9,1.07),dr=26+o.t*50;bough(cx+u*o.hw*.1,o.y-22-o.t*22,cx+u*hw,o.y+dr*(1-u*u*.45)+R(-9,9),13+o.t*11,8+(1-Math.abs(u))*4)});
 // shade below the next, higher layer
 }
// garlands of small warm lights
[[2.6,.68],[5,.74],[7.4,.77],[9.8,.8]].forEach(function(z,j){var i=Math.floor(z[0]),f=z[0]-i,a=rows[i],b=rows[i+1],y=a.y+(b.y-a.y)*f,hw=(a.hw+(b.hw-a.hw)*f)*z[1],n=Math.round(hw/13);
 for(var k=0;k<=n;k++){var u=-1+2*k/n,x=cx+u*hw,yy=y+16+u*(j%2?-13:13)+(1-u*u)*(26+hw*.1);glow(x,yy,17,'255,200,110',.5);g.fillStyle='#fff0c4';g.beginPath();g.arc(x,yy,3.1,0,7);g.fill()}});
[[0,894,250,17,.55],[-60,888,120,13,.8],[70,890,140,13,.8],[0,886,110,15,1],[0,884,70,12,1]].forEach(function(z){g.save();g.translate(cx+z[0],z[1]);g.scale(1,z[3]/z[2]);var q=g.createRadialGradient(0,0,0,0,0,z[2]);q.addColorStop(0,'rgba(240,246,252,'+z[4]+')');q.addColorStop(.6,'rgba(226,236,246,'+z[4]*.8+')');q.addColorStop(1,'rgba(226,236,246,0)');g.fillStyle=q;g.beginPath();g.arc(0,0,z[2],0,7);g.fill();g.restore()});
function ball(x,y,r,p){glow(x,y+3,r*1.5,'0,0,0',.35);g.fillStyle='#d9b56a';g.fillRect(x-r*.2,y-r*1.2,r*.4,r*.35);var q=g.createRadialGradient(x-r*.35,y-r*.4,r*.08,x,y,r);q.addColorStop(0,p[0]);q.addColorStop(.35,p[1]);q.addColorStop(1,p[2]);g.fillStyle=q;g.beginPath();g.arc(x,y,r,0,7);g.fill()}
var red=['#ffc4bd','#cf2f3b','#6d0d18'],gold=['#fff6d8','#e0ae55','#7d5317'];
[[1.5,.1,0],[2.4,-.5,1],[3.4,.5,0],[4.1,-.12,1],[4.7,-.66,0],[5.7,.3,1],[6.3,-.38,0],[6.6,.74,0],[7.6,.02,0],[8.2,-.74,1],[8.3,.5,1],[9.2,-.3,0],[9.6,.84,0],[10.3,.22,1],[10.5,-.62,0],[10.7,.58,0],[10.9,-.93,1],[11,-.16,1]].forEach(function(z){var i=Math.min(10,Math.floor(z[0])),f=z[0]-i,y=rows[i].y+(rows[i+1].y-rows[i].y)*f,hw=rows[i].hw+(rows[i+1].hw-rows[i].hw)*f;ball(cx+z[1]*hw*.9,y+26+(1-z[1]*z[1])*22,8+z[0]*.95,z[2]?gold:red)});
glow(cx,66,64,'255,214,130',.6);var s=0;g.beginPath();for(i=0;i<10;i++){var q=i%2?17:42,a=-Math.PI/2+i*Math.PI/5;g[i?'lineTo':'moveTo'](cx+q*Math.cos(a),68+q*Math.sin(a))}g.closePath();var y=g.createLinearGradient(0,26,0,108);y.addColorStop(0,'#fff3c9');y.addColorStop(1,'#e2a845');g.fillStyle=y;g.strokeStyle='#ffe7a6';g.lineJoin='round';g.lineWidth=3;g.fill();g.stroke();
return c.toDataURL('image/webp',.86)}
/* eslint-enable */

fs.mkdirSync(OUT, { recursive: true });
save('ornaments.svg', svg(1380, 0, 180, 124, hang([[ball, 1400, 42, 10], [star, 1436, 88, 15], [flake, 1474, 52, 13], [ball, 1510, 102, 12], [star, 1546, 40, 11]])));
save('ornaments-large.svg', svg(200, 0, 420, 370, hang([[star, 240, 250, 26], [ball, 330, 140, 20], [flake, 420, 330, 24], [ball, 510, 220, 16], [star, 590, 96, 18]])));
save('snow.svg', svg(890, 130, 1030, 520, snow(62, 900, 1910, 135, 640)));
save('snow-large.svg', svg(0, 0, 1920, 1080, snow(110, 20, 1900, 20, 1060, (x, y) => !(x > 720 && x < 1200 && y > 210 && y < 750))));   // none behind the logo and the name
save('hat.svg', svg(-66, -74, 170, 110, '<g transform="rotate(-14)"><path d="M-52 8C-44 -46 -6 -78 34 -66C62 -58 78 -34 84 -2C70 -18 58 -24 46 -24C52 -12 54 -2 54 8Z" fill="#c4283a"/><path d="M46 -24C40 -34 30 -42 18 -45C34 -44 50 -36 58 -23Z" fill="#8f1626"/><rect x="-62" y="0" width="126" height="26" rx="13" fill="#fffaf5"/><circle cx="86" cy="4" r="15" fill="#fffaf5"/></g>'));
require('./harness').run(5211, 9361, async ({ ev }) => {
  save('tree.webp', Buffer.from((await ev('(' + paint + ')()')).split('base64,')[1], 'base64'));
});
