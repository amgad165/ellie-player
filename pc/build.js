// Builds out/EllieForPC.exe with the C# compiler that is part of Windows.   npm run build-pc
'use strict';
const { execFileSync } = require('child_process');
const path = require('path'), fs = require('fs');
const csc = path.join(process.env.WINDIR || 'C:/Windows', 'Microsoft.NET/Framework64/v4.0.30319/csc.exe');
const out = path.join(__dirname, '..', 'out');
fs.mkdirSync(out, { recursive: true });
const f = (n) => path.join(__dirname, n), exe = process.argv[2] || path.join(out, 'EllieForPC.exe');
execFileSync(csc, ['/nologo', '/optimize+', '/warn:4', '/target:winexe', '/platform:anycpu', '/out:' + exe, '/win32icon:' + f('ellie.ico'), '/win32manifest:' + f('app.manifest'),
  '/r:System.Web.Extensions.dll', '/r:System.Drawing.dll', '/r:System.Windows.Forms.dll', '/r:System.Core.dll', f('Server.cs'), f('Program.cs')], { stdio: 'inherit' });
console.log('Wrote ' + exe + ' (' + Math.round(fs.statSync(exe).size / 1024) + ' KB)');
