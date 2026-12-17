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
