import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const html=readFileSync('index.html','utf8'),inventory=readFileSync('pelak-showroom-inventory.js','utf8'),approved=readFileSync('pelak-approved-ui.js','utf8');
test('public showroom uses one accessible heading, contained media and internal scrolling',()=>{
 assert.match(html,/id="pelakProOverlay" hidden aria-labelledby="pelakProOverlayTitle" role="dialog"/);
 const render=html.slice(html.indexOf('async function showFreePublic(slug)'),html.indexOf('window.pelakShowFreeShowroom=showFreePublic'));
 assert.equal((render.match(/textContent=p\.name/g)||[]).length,1);
 assert.match(html,/pelak-showroom-hero img\{[^}]*object-fit:contain/);
 assert.match(html,/\.is-public-showroom #pelakProOverlayBody\{[^}]*overflow:auto/);
 assert.match(render,/img\.onerror=\(\)=>figure\.remove\(\)/);
 assert.match(render,/if\(!live\(\)\)return/);
 assert.match(render,/contact.href='tel:'\+phone/);assert.match(render,/PelakPublicCard.phoneButton\(contact,'تماس با نمایشگاه'\)/);
 assert.match(approved,/pelak-showroom-inventory.js\?v=7/);
});
test('inventory remains paginated and private listing photos require the signer instead of a placeholder',()=>{
 assert.match(inventory,/\.psr-photo img\{position:absolute;inset:0;width:100%;height:100%;[^}]*object-fit:contain;object-position:center/);
 assert.match(inventory,/p_before:cursor\?\.created_at/);
 assert.match(inventory,/p_before_id:cursor\?\.id/);
 assert.match(inventory,/window\.PelakPublicCard\.mountGallery/);
 assert.match(inventory,/window\.PelakPublicCard\.createSigner/);
 assert.match(inventory,/select\('id,image_paths,expires_at'\)\.in\('id',ids\)/);
 assert.match(inventory,/image_paths\[0\]===e.cover/);
 assert.doesNotMatch(inventory,/getPublicUrl/);
 assert.doesNotMatch(inventory,/cover.hidden=true/);
 assert.match(inventory,/psr-card:last-child:nth-child\(odd\)\{grid-column:1\/-1\}/);
 assert.match(inventory,/\.psr-grid:empty\{display:none\}/);
 assert.match(inventory,/eq\('listing_status','published'\)/);
});
