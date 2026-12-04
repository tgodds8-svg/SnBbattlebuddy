#!/usr/bin/env node
'use strict';
/* Offline sanity checks (scripts/check.js). Run: npm run check
 *
 * Catches the mistakes that would otherwise only show up on a phone:
 *  - syntax errors in any www/js file
 *  - broken JSON in www/data
 *  - unbalanced ADMIN markers (make-public.js would fail or leak admin UI)
 *  - ids used by the JS ($('x') / getElementById) that are missing from index.html
 *  - an API key or token committed into the source
 */
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const ROOT = path.join(__dirname, '..');
const WWW = path.join(ROOT, 'www');
let failures = 0;
const ok = (m) => console.log('  ok   ' + m);
const bad = (m) => { failures++; console.log('  FAIL ' + m); };

const jsFiles = fs.readdirSync(path.join(WWW, 'js')).filter(f => f.endsWith('.js')).map(f => path.join('js', f));
const read = (rel) => fs.readFileSync(path.join(WWW, rel), 'utf8');

console.log('JavaScript syntax');
for (const rel of jsFiles) {
  try { new vm.Script(read(rel), { filename: rel }); ok(rel); }
  catch (e) { bad(rel + ': ' + e.message); }
}

console.log('JSON data');
for (const f of fs.readdirSync(path.join(WWW, 'data')).filter(f => f.endsWith('.json'))) {
  try { JSON.parse(read(path.join('data', f))); ok('data/' + f); }
  catch (e) { bad('data/' + f + ': ' + e.message); }
}

console.log('ADMIN markers');
for (const rel of ['index.html', 'js/ai.js', 'js/first-mate-ui.js', 'styles.css']) {
  const t = read(rel);
  const html = rel.endsWith('.html');
  const open = html ? '<!-- ADMIN:BEGIN -->' : '/* ADMIN:BEGIN */';
  const close = html ? '<!-- ADMIN:END -->' : '/* ADMIN:END */';
  const b = t.split(open).length - 1;
  const e = t.split(close).length - 1;
  if (b > 0 && b === e) ok(rel + ' (' + b + ' span(s))');
  else bad(rel + ': BEGIN=' + b + ' END=' + e);
}

console.log('HTML ids referenced from JS');
const html = read('index.html');
const ids = new Set([...html.matchAll(/\bid="([^"]+)"/g)].map(m => m[1]));
const dupes = [...html.matchAll(/\bid="([^"]+)"/g)].map(m => m[1]).filter((v, i, a) => a.indexOf(v) !== i);
if (dupes.length) bad('duplicate ids in index.html: ' + [...new Set(dupes)].join(', ')); else ok('no duplicate ids');
// Ids the JS creates itself at runtime.
const runtime = new Set(['toast', 'btn-reload', 'code-text', 'code-action', 'armor-slot-wrap', 'armor-slot-box',
  'we-shots', 'we-tier', 'we-flat', 'we-pct', 'we-status', 'we-mods', 'we-addmod', 'we-done', 'tree-unstoppable-note']);
const missing = new Set();
for (const rel of jsFiles) {
  const t = read(rel);
  for (const m of t.matchAll(/(?:\$|getElementById|_el)\(\s*'([\w-]+)'\s*\)/g)) {
    if (!ids.has(m[1]) && !runtime.has(m[1])) missing.add(rel + ' -> #' + m[1]);
  }
}
if (missing.size) missing.forEach(m => bad('missing id ' + m)); else ok('every referenced id exists');

console.log('Secrets');
const secretRe = /(sk-[A-Za-z0-9]{20,}|AKIA[0-9A-Z]{16}|ghp_[A-Za-z0-9]{30,}|Bearer\s+[A-Za-z0-9._-]{30,})/;
for (const rel of [...jsFiles, 'index.html', 'styles.css']) {
  if (secretRe.test(read(rel))) bad(rel + ' looks like it contains a secret');
}
if (!failures) ok('no keys or tokens in source');

console.log(failures ? `\n${failures} check(s) failed` : '\nAll checks passed');
process.exit(failures ? 1 : 0);
