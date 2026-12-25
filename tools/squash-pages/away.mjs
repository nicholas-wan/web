// The squash match is published at its own address (make.mjs). The owner, 25 Dec 2026: "take down my own page too".
// Run on the built site just before it is uploaded: /squash becomes a page that only forwards to that address (a shared
// link keeps its match code, which is the part after #), and the match's own files leave the site.
// node tools/squash-pages/away.mjs [dist]   The tests run before this, on the real page.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { HOME } from './make.mjs';

export const away = dist => {
  const page = path.join(dist, 'squash.html');
  if (!fs.existsSync(page)) throw new Error('No squash.html in ' + dist);
  fs.writeFileSync(page, `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1.0" />
<title>Squash has moved</title>
<meta name="robots" content="noindex" />
<link rel="canonical" href="${HOME}/" />
<script>location.replace(${JSON.stringify(HOME + '/')} + location.hash)</script>
<meta http-equiv="refresh" content="0;url=${HOME}/" />
<style>body{margin:0;min-height:100vh;display:grid;place-items:center;background:#020912;color:#cfe9e6;font:500 18px/1.5 system-ui,Arial,sans-serif}a{color:#9df4de}</style>
</head>
<body><p>The squash game has moved to <a href="${HOME}/">${HOME.replace('https://', '')}</a>.</p></body>
</html>
`);
  for (const gone of ['assets/js/hero-projects.js', 'assets/js/squash.js', 'assets/js/squash-duo.js', 'assets/js/squash-touch.js', 'assets/js/squash-tutorial.js', 'assets/data/squash-lessons.json', 'assets/css/squash.css', 'assets/audio/marker', 'assets/audio/crowd', 'images/squash'])
    fs.rmSync(path.join(dist, gone), { recursive: true, force: true });
  const map = path.join(dist, 'sitemap.xml');
  if (fs.existsSync(map)) fs.writeFileSync(map, fs.readFileSync(map, 'utf8').replace(/^\s*<url><loc>[^<]*\/squash<\/loc><\/url>\r?\n/m, ''));
};

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  away(path.resolve(process.argv[2] || path.join(path.dirname(fileURLToPath(import.meta.url)), '../../dist')));
  console.log('The site forwards /squash to ' + HOME);
}
