import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {test} from 'node:test';
const html=readFileSync('index.html','utf8');
const admin=readFileSync('pelak-admin-sections.js','utf8');
const intro=readFileSync('pelak-startup-intro.js','utf8');
test('the startup page does not eagerly request or mount admin tabs',()=>{
 assert.doesNotMatch(html,/<script[^>]+(?:src="[^"]*pelak-admin-sections|id="pelak-admin-sections-script-v1")/);
 assert.match(html,/if\(view==='admin'\)prepareAdminPanel\(\)/);
 assert.match(html,/!adminAllowed\|\|viewNow!=='admin'\|\|!root\|\|!notice/);
 assert.match(html,/window\.pelakMountAdminSections\?\.\(\)!==true/);
 assert.match(admin,/window\.pelakMountAdminSections=init/);
 assert.doesNotMatch(admin,/DOMContentLoaded/);
});
test('both website and installed web app paint the real shell without an artificial cover',()=>{
 const gate=html.match(/<script id="pelak-pwa-startup-gate">([\s\S]*?)<\/script>/)[1];
 assert.match(gate,/if\(approved\)\{[\s\S]*root\.classList\.add\('pelak-site-fallback'\)/);
 assert.doesNotMatch(html,/pelak-startup-pending|pelak-early-startup-intro|pelak-pwa-startup-cover|pelak-site-startup-controller|#pelak-site-startup/);
 assert.doesNotMatch(intro,/setTimeout|appendChild|createElement/);
 assert.ok(html.indexOf('id="pelak-fallback-shell-geometry"')<html.indexOf('</head>'));
});
