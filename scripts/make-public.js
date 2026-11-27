#!/usr/bin/env node
'use strict';
/* Public-flavor build step (scripts/make-public.js).
 *
 * Turns the admin build's source into the PUBLIC flavor, in place:
 *  1. Removes every ADMIN-marked span from the web assets (the Admin tab
 *     markup + nav button in index.html, the admin methods/fields in
 *     ai.js + first-mate-ui.js, the admin-only rules in styles.css).
 *     Markers are `<!-- ADMIN:BEGIN -->` / `<!-- ADMIN:END -->` in HTML
 *     and `/* ADMIN:BEGIN *\/` / `/* ADMIN:END *\/` in JS/CSS. The admin
 *     build never runs this script, so it is untouched.
 *  2. Re-points capacitor.config.json at the public identity
 *     (com.luke.snbloadouts.public / "SnB Loadouts Public") so the public
 *     APK installs side by side with the admin build.
 *
 * It fails loudly on unbalanced markers or on zero spans found — a public
 * build must never silently ship admin UI. Run from the repo root:
 *   node scripts/make-public.js
 */
const fs = require('fs');
const path = require('path');

const ROOT = process.cwd();
const FILES = [
  'www/index.html',
  'www/js/ai.js',
  'www/js/first-mate-ui.js',
  'www/styles.css',
];
const PUBLIC_APP_ID = 'com.luke.snbloadouts.public';
const PUBLIC_APP_NAME = 'SnB Loadouts Public';

function stripSpans(text, rel, open, close) {
  let out = text;
  let removed = 0;
  for (;;) {
    const i = out.indexOf(open);
    if (i === -1) break;
    const j = out.indexOf(close, i + open.length);
    if (j === -1) throw new Error(rel + ': ADMIN:BEGIN without matching ADMIN:END');
    out = out.slice(0, i) + out.slice(j + close.length);
    removed++;
  }
  if (out.includes(close)) throw new Error(rel + ': stray ADMIN:END without ADMIN:BEGIN');
  return { text: out, removed };
}

function main() {
  for (const rel of FILES) {
    const file = path.join(ROOT, rel);
    const text = fs.readFileSync(file, 'utf8');
    const isHtml = rel.endsWith('.html');
    const open = isHtml ? '<!-- ADMIN:BEGIN -->' : '/* ADMIN:BEGIN */';
    const close = isHtml ? '<!-- ADMIN:END -->' : '/* ADMIN:END */';
    const seen = text.split(open).length - 1;
    const r = stripSpans(text, rel, open, close);
    if (r.removed === 0 || r.removed !== seen) {
      throw new Error(rel + ': marker mismatch (BEGIN seen: ' + seen + ', spans removed: ' + r.removed + ')');
    }
    // Collapse the blank lines left behind by removed spans.
    r.text = r.text.replace(/\n{4,}/g, '\n\n\n');
    fs.writeFileSync(file, r.text);
    console.log(rel + ': removed ' + r.removed + ' admin span(s)');
  }
  const cfgPath = path.join(ROOT, 'capacitor.config.json');
  const cfg = JSON.parse(fs.readFileSync(cfgPath, 'utf8'));
  cfg.appId = PUBLIC_APP_ID;
  cfg.appName = PUBLIC_APP_NAME;
  fs.writeFileSync(cfgPath, JSON.stringify(cfg, null, 2) + '\n');
  console.log('capacitor.config.json: appId=' + PUBLIC_APP_ID + ' appName=' + PUBLIC_APP_NAME);
  console.log('public flavor ready');
}

main();
