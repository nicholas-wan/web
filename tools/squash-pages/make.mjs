// The squash match alone, for its own address (Cloudflare Pages): the built page as index.html with nothing of the
// site round it, and only the files it loads. The owner, 25 Dec 2026: "dont put my name in the cloudflare page".
// node tools/squash-pages/make.mjs   after tools/site.ps1 build; writes dist-squash/, which is not tracked.
// The site's own /squash only forwards to this address (tools/squash-pages/away.mjs, run before the site is uploaded).
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export const HOME = 'https://mono-squash.pages.dev';
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..'), dist = path.join(root, 'dist'), out = path.join(root, 'dist-squash');

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  let html = fs.readFileSync(path.join(dist, 'squash.html'), 'utf8');
  // Each piece must be there exactly once: a page that changed stops the copy instead of leaking a line of the site.
  const swap = (find, put) => { const all = html.match(new RegExp(find.source, find.flags + 'g')) || []; if (all.length !== 1) throw new Error(all.length + ' of ' + find); html = html.replace(find, put); };
  swap(/<title>[^<]*<\/title>/, '<title>Mono Squash</title>');
  swap(/<link rel="canonical" href="[^"]*" \/>/, `<link rel="canonical" href="${HOME}/" />`);
  swap(/<meta property="og:title" content="[^"]*" \/>/, '<meta property="og:title" content="Mono Squash" />');
  swap(/<meta property="og:url" content="[^"]*" \/>/, `<meta property="og:url" content="${HOME}/" />`);
  swap(/<meta property="og:image" content="[^"]*" \/>/, `<meta property="og:image" content="${HOME}/images/squash/share.jpg" />`);
  swap(/\s*<link rel="manifest" href="site\.webmanifest" \/>/, '');
  // The site's icon is the owner's initial: the copy has the game's own mark.
  swap(/<link rel="shortcut icon" type="image\/png" href="images\/favicon\.png" \/>/, '<link rel="icon" type="image/svg+xml" href="images/icon.svg" />');
  swap(/\s*<link rel="apple-touch-icon" sizes="180x180" href="images\/apple-touch-icon\.png" \/>/, '');
  swap(/<header id="header">[\s\S]*?<\/header>\s*/, '');
  swap(/<nav id="nav">[\s\S]*?<\/nav>\s*/, '');
  swap(/<footer id="footer">[\s\S]*?<\/footer>\s*/, '');
  swap(/\s*<!-- The site's bar is not shown on this page[^>]*-->\s*<a class="squash-home" href="\/">[^<]*<\/a>/, '');
  swap(/\s*<script type="speculationrules">[\s\S]*?<\/script>/, '');

  fs.rmSync(out, { recursive: true, force: true });
  const copy = name => fs.cpSync(path.join(dist, name), path.join(out, name), { recursive: true });
  for (const name of ['assets/css/main.css', 'assets/css/custom.css', 'assets/css/icons.css', 'assets/css/squash.css', 'assets/css/noscript.css',
    'assets/js/main.js', 'assets/js/squash.js', 'assets/js/hero-projects.js', 'assets/js/squash-duo.js', 'assets/js/squash-touch.js', 'assets/js/squash-tutorial.js', 'assets/data/squash-lessons.json',
    'assets/fonts', 'assets/audio', 'assets/icons/fontawesome', 'images/squash']) copy(name);
  fs.cpSync(path.join(dist, 'images/projects/icon-squash.svg'), path.join(out, 'images/icon.svg'));
  fs.writeFileSync(path.join(out, 'index.html'), html);

  // Nothing in the copy may name the owner or lead back to his site.
  const named = [], walk = dir => { for (const item of fs.readdirSync(dir, { withFileTypes: true })) { const file = path.join(dir, item.name);
    if (item.isDirectory()) walk(file); else if (/\.(html|css|js|json|svg|txt|webmanifest)$/.test(item.name) && /nicholas/i.test(fs.readFileSync(file, 'utf8'))) named.push(path.relative(out, file)); } };
  walk(out);
  if (named.length) throw new Error('These files of the copy name the owner: ' + named.join(', '));
  let files = 0, bytes = 0; const count = dir => { for (const item of fs.readdirSync(dir, { withFileTypes: true })) { const file = path.join(dir, item.name); if (item.isDirectory()) count(file); else { files++; bytes += fs.statSync(file).size; } } };
  count(out);
  console.log(`Wrote dist-squash: ${files} files, ${(bytes / 1048576).toFixed(1)} MB, for ${HOME}`);
}
