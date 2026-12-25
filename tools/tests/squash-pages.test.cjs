// The squash match's own address (tools/squash-pages): the site's /squash only forwards there.
const test = require('node:test'), assert = require('node:assert'), fs = require('node:fs'), os = require('node:os'), path = require('node:path'), { pathToFileURL } = require('node:url');
const root = path.join(__dirname, '../..'), load = name => import(pathToFileURL(path.join(root, 'tools/squash-pages', name)).href);

test('the site forwards /squash to the match\'s own address and keeps none of its files', async () => {
  const { HOME } = await load('make.mjs'), { away } = await load('away.mjs'), dist = fs.mkdtempSync(path.join(os.tmpdir(), 'away-'));
  fs.mkdirSync(path.join(dist, 'assets/js'), { recursive: true });
  fs.writeFileSync(path.join(dist, 'squash.html'), '<title>the match</title>');
  fs.writeFileSync(path.join(dist, 'assets/js/hero-projects.js'), '1');
  fs.writeFileSync(path.join(dist, 'assets/js/main.js'), '1');
  fs.writeFileSync(path.join(dist, 'sitemap.xml'), '<urlset>\n  <url><loc>https://example.test/projects</loc></url>\n  <url><loc>https://example.test/squash</loc></url>\n</urlset>\n');
  away(dist);
  const page = fs.readFileSync(path.join(dist, 'squash.html'), 'utf8');
  assert.match(HOME, /^https:\/\/[a-z0-9-]+\.pages\.dev$/);
  assert.ok(page.includes(`location.replace("${HOME}/" + location.hash)`) && page.includes(`url=${HOME}/`) && !page.includes('the match'));
  assert.ok(!fs.existsSync(path.join(dist, 'assets/js/hero-projects.js')) && fs.existsSync(path.join(dist, 'assets/js/main.js')));
  assert.equal(fs.readFileSync(path.join(dist, 'sitemap.xml'), 'utf8'), '<urlset>\n  <url><loc>https://example.test/projects</loc></url>\n</urlset>\n');
  fs.rmSync(dist, { recursive: true, force: true });
});

test('Projects and its menu link to the same address, and the relay lets it in', async () => {
  const { HOME } = await load('make.mjs'), read = file => fs.readFileSync(path.join(root, file), 'utf8');
  assert.ok(read('projects.html').includes(`<a class="pj-game__go" href="${HOME}/">`));
  assert.ok(read('assets/js/nav-shortcuts.js').includes(`'${HOME}/'`));
  assert.ok(read('tools/squash-relay/wrangler.toml').match(/^ORIGINS = "(.*)"$/m)[1].split(',').includes(HOME));
});
