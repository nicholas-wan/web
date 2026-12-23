// Pack only personal.src.js. The original line-art study stores coordinates
// in base 36 and shortens the scene's private vocabulary. Names shared with
// the hero engine (including room) must stay public.
'use strict';
const fs = require('node:fs'), path = require('node:path');
const src = fs.readFileSync(path.join(__dirname, 'personal.src.js'), 'utf8').replace(/\r/g, '');
const target = path.resolve(__dirname, '../../../assets/js/hero-personal.js');
const head = src.match(/^\/\*[\s\S]*?\*\/\n/)[0], out = src.slice(head.length).replace(/\/\*[\s\S]*?\*\//g, '').split('\n').map(l => l.replace(/ \/\/ .*$/, '').trim()).filter(l => l && !l.startsWith('//')).map(l =>
  l.split(/('[^']*'|`[^`]*`)/).map((t, i) => i % 2 ? t.startsWith('`') ? t.replace(/, /g, ',') : t : t.replace(/([-+]) (?=[-+])/g, '$1\u0001').replace(/ ?([=+\-*/<>!&|?:,;{}()[\]]) ?/g, '$1').replace(/\u0001/g, ' ').replace(/\b0\./g, '.').replace(/;}/g, '}')).join('')).join('\n');
// The scene's own helpers and tables get short names.
let body = out.replace(/const\{(cos,[^}]*)\}=Math,/, (m, l) => 'const{' + l.split(',').map(n => n + ':' + n).join(',') + '}=Math,');
if (/play\(/.test(body)) body = body.replace('}=Math,', '}=Math,Smooth=smooth,Clamp=clamp,').replace(/(?<!=)\bsmooth\(/g, 'Smooth(').replace(/(?<!=)\bclamp\(/g, 'Clamp(');
// Whole-number tables as two base-36 letters a number.
if (/live:/.test(body) && /parseInt\(v,36/.test(body)) { const pk = l => "'" + l.split(',').map(v => (v * 2 + 400).toString(36).padStart(2, '0')).join('') + "'"; body = body.replace(/\blist\((\d),(-?[\d.]+(?:,-?[\d.]+){7,})\)/g, (m, n, l) => l.split(',').some(v => v * 2 % 1) ? m : `list(${n},${pk(l)})`).replace(/\[(\d+(?:,\d+){12,})\]/g, (m, l) => pk(l)).replace(/map\(a=>list\(3,\.\.\.a\)\)/g, 'map(a=>list(3,a))'); }
// Neighbouring one-line consts share a const.
{ const L = body.split('\n'), o = []; for (const l of L) { const p = o[o.length - 1]; if (p && l.startsWith('const') && /^(const|,)/.test(p) && p.endsWith(';') && p.indexOf(';') === p.length - 1) { o[o.length - 1] = p.slice(0, -1); o.push(',' + l.slice(5).trim()); } else o.push(l); } body = o.join('\n'); }
let n = 0; const Q = 'abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789_';
for (const w of ['curve', 'sides', 'blend', 'within', 'drawLimb', 'watch', 'blink', 'BLOBS', 'INNER', 'SHUT', 'BLAZE', 'TABBY', 'LEGS', 'HIND', 'HAUNCH', 'REACH', 'PATH', 'PASS', 'START', 'shape', 'limb', 'marks', 'list', 'mark', 'spring', 'arms', 'toward', 'look', 'dist', 'any', 'PAW', 'EAR', 'LOW', 'TAIL', 'BIB', 'PAD', 'span', 'fill', 'edge', 'parts', 'pose', 'play', 'fly', 'put',
  'Smooth', 'Clamp', 'cos', 'sin', 'hypot', 'sqrt', 'tanh', 'abs', 'min', 'max', 'exp', 'doze', 'lean', 'flat', 'breath', 'flick', 'groom', 'roots', 'stand', 'quick', 'held', 'rise', 'ready', 'near', 'own', 'wink', 'under', 'hull', 'blobs', 'pull', 'disc', 'back', 'fast', 'late', 'body', 'white', 'leg', 'turn', 'assign', 'times', 'lick', 'busy', 'nap', 'dip', 'far', 'may', 'glide', 'swat', 'sleep', 'taps', 'night', 'tone', 'hush', 'size', 'kind', 'AIR', 'ink', 'pale', 'mid', 'calm', 'half', 'bands', 'from', 'soon', 'low', 'paw', 'headFur', 'limbFur', 'furry', 'strands', 'TONES', 'NIGHT', 'hairs', 'hair', 'HOLLOW', 'UNDER', 'inside', 'noise', 'tabby', 'pelts', 'pelt', 'small', 'EARS', 'spot', 'dot3', 'real', 'BARS', 'blob', 'blot', 'FACE', 'lamp', 'coat', 'comb', 'flow', 'neck', 'CAT', 'LID', 'BED', 'LEG', 'rnd', 'rim', 'tint', 'area', 'shade', 'forms', 'strokes', 'atan2', 'random', 'acos', 'shine', 'only', 'edgeOf', 'thin', 'reach', 'swipe', 'stand', 'taps', 'joints']) {
  const to = ['$', '_', 'W'][n / 63 | 0] + Q[n++ % 63]; body = body.replace(new RegExp('\\?' + w + ':', 'g'), () => '?' + to + ':'); body = body.replace(new RegExp("(?<!(?<!\\.\\.)\\.|[\\w'$])" + w + "\\b(?!'|:)", 'g'), () => to);
  for (const m of body.matchAll(new RegExp("(?<![.\\w'$])" + w + "\\b(?!')", 'g'))) if (!/[{,]$/.test(body.slice(0, m.index).trim())) console.log('left', w, body.slice(m.index - 25, m.index + 15));
}
// The scene's own properties too; then let for const, and no line breaks where a line plainly goes on.
if (/\blive:/.test(body)) {
  let k = 0; for (const w of ['latte', 'ears', 'pitch', 'roll', 'yaw', 'open', 'cross', 'rest', 'warm', 'legs', 'over', 'hit', 'wait', 'bout', 'pace', 'skin', 'flip', 'size', 'cool', 'tail', 'seen', 'gone', 'last', 'toe', 'out', 'bib', 'cut', 'muz', 'own', 'tip', 'lick', 'run', 'big', ...(/parseInt/.test(body) ? ['wide', 'licks', 'done', 'lean', 'sleep', 'doze', 'kind', 'end', 'now', 'next', 'taps', 'wet', 'shy', 'was', 'rate', 'veil', 'high', 'room', 'side', 'droop', 'lift', 'soft', 'law', 'face', 'fade', 'fold', 'bow', 'aim', 'line', 'head', 'perch', 'shut', 'gap', 'nose', 'tuck', 'half', 'shove', 'fan', 'tap', 'up', 'LAND', 'way', 'bend', 'ang', 'ear', 'col', 'lid', 'eye', 'all', 'lag'] : [])]) { const to = 'JQXZ'[k / 26 | 0] + 'abcdefghijklmnopqrstuvwxyz'[k++ % 26];
    if (w === 'room') continue;
    body = body.replace(new RegExp('(?<!\\$|source-)\\b' + w + '\\b', 'g'), () => to); }
  body = body.replace(/\.forEach\(/g, '.map(').replace(/\bconst\b/g, 'let').replace(/([;{,(])\n/g, '$1').replace(/\n(?=[},])/g, '');
  // One let after another becomes one let.
  if (/parseInt/.test(body)) {
    let out = '', start = [0], quote = '';
    for (let i = 0; i < body.length; i++) {
      const c = body[i];
      if (quote) { if (c === quote) quote = ''; } else if (c === "'" || c === '`') quote = c;
      else if ('([{'.includes(c)) { out += c; start.push(out.length); continue; } else if (')]}'.includes(c)) { start.pop(); if (c === '}' && body[i + 1] !== ')' ) { out += c; if (!/^[,;.)\]}]/.test(body[i + 1] || '') && !/^let/.test(out.slice(start[start.length - 1]))) start[start.length - 1] = out.length; continue; } }
      else if (c === ';' || c === '\n') {
        const st = out.slice(start[start.length - 1]);
        if (c === ';' && /^let[ {[]/.test(st) && /^let[ {[]/.test(body.slice(i + 1))) { out += ','; i += 3; if (body[i + 1] === ' ') i++; continue; }
        out += c; start[start.length - 1] = out.length; continue;
      }
      out += c;
    }
    body = out;
  }
}
if (/parseInt/.test(body)) body = body.replace(/([{,])(\w+):\2(?=[,}])/g, '$1$2').replace(/\bsmooth\(/g, '$$S(').replace(/\bclamp\(/g, '$$T(');
// Long property names used often are kept once.
if (/parseInt/.test(body)) { const c = {}; for (const m of body.matchAll(/(?<!\.)\.([a-zA-Z]{4,})\b/g)) c[m[1]] = (c[m[1]] || 0) + 1; let k = 0, d = ''; for (const [w, n] of Object.entries(c).sort((a, b) => b[1] * b[0].length - a[1] * a[0].length)) { if (n * (w.length - 3) < w.length + 9 || k > 25) continue; const id = 'Y' + 'abcdefghijklmnopqrstuvwxyz'[k++]; if (new RegExp('\\b' + id + '\\b').test(body)) throw id; d += `,${id}='${w}'`; body = body.replace(new RegExp('(?<!\\.)\\.' + w + '\\b', 'g'), () => `[${id}]`).replace(new RegExp('\\b([a-zA-Z_$])\\.\\.\\.', 'g'), '$1...'); } body = 'let ' + d.slice(1) + ';\n' + body; }
const file = `/* Generated by node tools/scenes/cats/pack.cjs from personal.src.js.
   The homepage loads Mocha and Latte on the first mouse hover. */
window.heroPictures.personal = function (HERO) {
'use strict';
const { DARK, INK, PALE, SCENES, TAU, clamp, ease, light, LOOP, match, mix, polygon, ring, smooth, still, trace } = HERO;
${head}${body.trim()}
};
`;
if (process.argv.includes('--check')) {
  if (file !== fs.readFileSync(target, 'utf8').replace(/\r/g, '')) throw Error('Run node tools/scenes/cats/pack.cjs');
} else fs.writeFileSync(target, file);
