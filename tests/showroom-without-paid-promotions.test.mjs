import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const html=readFileSync('index.html','utf8');
test('showroom no longer renders paid assistant or promotion calls to action',()=>{
 for(const token of ['pelakFreeAiActivate','pelak-free-ai-box','p526-showcase','جایگاه ویژه نمایشگاه‌های پلاک','data-v526-jump="promotions"','data-pro-tab="promotions"','pelakProPaywall','pelakProPlanForm','pelak_pro_request_subscription','pelak_pro_promote_listing'])assert.ok(!html.includes(token),token);
 assert.doesNotMatch(html,/تنها فعال‌سازی دستیار هوش مصنوعی|دستیار هوش مصنوعی اختیاری و پولی/);
});
test('free showroom form, gallery, directory, messages, owner listing management, and admin payment history remain',()=>{
 for(const token of ['pelakProfileSave','pelakProfileAvatarFile','pelakProfileCoverFile','pelak_free_showroom_save','pelak_free_showroom_media_save','pelak_public_showroom_directory','پیام‌های نمایشگاه‌ها','pelakDealerAllListings','pelak_my_listing_management_page','pelak_pro_owner_payment_queue','pelakProOwnerQueue'])assert.ok(html.includes(token),token);
 assert.match(html,/id="pelakDealerAllListings"[^>]*>مدیریت همهٔ آگهی‌ها<\/button>\s*<div class="p526-workspace">/);
});
