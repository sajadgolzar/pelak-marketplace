import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const html=readFileSync('index.html','utf8');
test('dealer header and actual submit use newcomer registration wording and active editing wording',()=>{
 assert.match(html,/id="pelakDealerSignupCta"[^>]*>ثبت نمایشگاه/);
 assert.match(html,/id="pelakProfileSave"[^>]*>ثبت نمایشگاه/);
 assert.match(html,/existing\?'ذخیره تغییرات':'ثبت نمایشگاه'/);
 assert.match(html,/if\(!user\)\{\$\('pelakDealerLogin'\)\.click\(\);return;\}/);
});
test('restoring local session while dealer route is open refreshes the hidden form and invalidates prior owner response',()=>{
 assert.match(html,/function updateAuth[^\n]+pelakRefreshShowroomAccount\?\./);
 assert.match(html,/if\(changed&&dealerPageVisible\(\)\)window.dispatchEvent\(new Event\('pelak:dealer-panel-open'\)\)/);
 assert.match(html,/user\?\.id!==owner\|\|profileRequest!==request/);
 assert.match(html,/avatar&&\/\^https:[^\n]+avatarPlaceholder/);
 assert.match(html,/else \$\('pelakProfilePreview'\)\.style\.backgroundImage='';/);
});


test('installed drawer groups unified registration and showroom management and retains directory and messages',()=>{
 assert.match(html,/\['کسب‌وکارهای مجازی',\['مشاهده کسب‌وکارهای ثبت‌شده','ثبت کسب‌وکار مجازی','مدیریت کسب‌وکار من','پیام‌های کسب‌وکار'\]\]/);
 assert.match(html,/\['ثبت کسب‌وکار مجازی','business-register'\],\['مدیریت کسب‌وکار من','business-manage'\]/);
 assert.doesNotMatch(html,/html\.pelak-pwa-mode #pelakMenuItems button\[data-target="dealer"\]/);
 assert.match(html,/این حساب قبلاً نمایشگاه دارد/);
 assert.match(html,/هنوز نمایشگاهی برای این حساب ثبت نشده است/);
 assert.match(html,/'pelakDealerAllListings'\)\.onclick=\(\)=>\{if\(user\)window\.pelakOpenAllMine\(\)/);
});
