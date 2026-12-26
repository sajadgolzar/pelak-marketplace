import {readFileSync} from 'node:fs';
import test from 'node:test';
import assert from 'node:assert/strict';
const source=readFileSync('pelak-geography-map.mjs','utf8'),street=readFileSync('pelak-street-point-map.mjs','utf8');
test('street preview starts with closed unmounted approximate fallback',()=>{const preview=source.slice(source.indexOf('export async function mountGeographyMap'));assert.match(preview,/details\.open=false;root\.replaceChildren/);assert.match(preview,/if\(!active\|\|!details\.open\|\|fallback\)return/);assert.doesNotMatch(preview,/const fallback=await mountSchematicMap/);assert.match(preview,/details\.open=true;[\s\S]*?void ensureFallback/);});
test('exact picker has a loading/status message until street tiles arrive',()=>{assert.match(source,/if\(\(pointOnly\|\|displayPoint\)&&!forceSchematic\)root\.textContent=/);assert.match(street,/status\.textContent='در حال دریافت نقشه خیابانی…'/);assert.match(street,/if\(!ok\)\{pendingFallback=true;dispose\(\);return null;\}/);});
