/**
 * Copies static assets into build/ so the folder is a complete extension package.
 * Run after tsc. Admin dashboard is hosted at http://localhost:8443/admin (NestJS).
 */

const fs = require('fs');
const path = require('path');

const ROOT = path.join(__dirname, '..');
const BUILD = path.join(ROOT, 'build');

const files = ['manifest.json', 'popup-local-server.html', 'redirect-rules.html', 'redirect-rules.js'];
const dirs = ['icons'];

if (!fs.existsSync(BUILD)) {
  fs.mkdirSync(BUILD, { recursive: true });
}

for (const f of files) {
  const src = path.join(ROOT, f);
  const dest = path.join(BUILD, f);
  if (fs.existsSync(src)) {
    fs.copyFileSync(src, dest);
    console.log('Copied', f);
  }
}

for (const d of dirs) {
  const src = path.join(ROOT, d);
  const dest = path.join(BUILD, d);
  if (fs.existsSync(src)) {
    fs.cpSync(src, dest, { recursive: true });
    console.log('Copied dir', d);
  }
}

console.log('Extension package assets copied to build/');
