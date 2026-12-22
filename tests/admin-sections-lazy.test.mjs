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
test('installed branding cannot keep menus locked while waiting for listings',()=>{
 assert.equal(html.match(/<script id="pelak-early-startup-intro">([\s\S]*?)<\/script>/)[1].trim(),intro.trim());
 assert.match(intro,/watchdog=setTimeout\(close,1650\)/);
 assert.doesNotMatch(intro,/pelak:public-loaded|pelak:startup-settled/);
 assert.match(intro,/prefers-reduced-motion: reduce/);
});

test('website never creates a launch cover; installed home retains its animation',()=>{
 const gate=html.match(/<script id="pelak-pwa-startup-gate">([\s\S]*?)<\/script>/)[1];
 assert.match(gate,/const installedLaunch=standalone&&approved&&!matchMedia/);
 assert.match(gate,/if\(installedLaunch\)\{root\.classList\.add\('pelak-startup-pending'/);
 assert.match(gate,/else if\(approved\)\{[\s\S]*root\.classList\.add\('pelak-site-fallback'\)/);
 assert.doesNotMatch(html,/pelak-site-layout-pending|pelak-site-startup-controller|#pelak-site-startup/);
 assert.match(html,/id="pelak-early-startup-intro"/);
 assert.ok(html.indexOf('id="pelak-fallback-shell-geometry"')<html.indexOf('</head>'));
});
