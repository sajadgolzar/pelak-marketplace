const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const html=fs.readFileSync(require.resolve('../index.html'),'utf8');
test('the initial desktop cover reserves a native scrollbar without modifying settled page CSS',()=>{
 const pending=html.match(/<style id="pelak-pwa-startup-cover">([\s\S]*?)<\/style>/)?.[1];
 assert.ok(pending);
 assert.match(pending,/@media\(min-width:761px\)\{html\.pelak-site-layout-pending\{scrollbar-gutter:stable\}\}/);
 assert.equal((pending.match(/scrollbar-gutter\s*:/g)||[]).length,1);
 assert.match(html,/root\.classList\.remove\('pelak-site-layout-pending','pelak-initial-layout','pelak-initial-mobile'\);cover\.remove\(\)/);
});
