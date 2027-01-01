import assert from 'node:assert/strict';
import test from 'node:test';
import {readFileSync} from 'node:fs';
const index=readFileSync('index.html','utf8'),about=readFileSync('about/index.html','utf8'),css=readFileSync('about/intro.css','utf8');
test('the introduction link lives in the drawer and its early fallback, not the listings page',()=>{
 assert.doesNotMatch(index,/id="pelakIntroLink"|class="pelak-intro-link"/);
 assert.match(index,/registration:'\/registration\/',about:'\/about\/'/);
 const fallback=index.match(/id="pelakMenuFallback"[^>]*>([\s\S]*?)<\/nav>/)[1];
 assert.equal((fallback.match(/href="\/about\/"/g)||[]).length,1);
 assert.match(index,/\['درباره پلاک','about'\]/);
});
test('advanced vehicle search is removed only from the drawer, preserving the actual vehicle search',()=>{
 const title='جست‌وجوی پیشرفته';
 assert.ok(!index.includes(",['"+title+"','search']"));
 assert.ok(!index.includes(",'"+title+"'"));
 assert.match(index,/class="pv-shortcut" data-pelak-view="search"/);
 assert.match(index,/id="searchBtn"/);
 assert.match(index,/id="engineSearchUnit"/);
});
test('new service descriptions state actual availability and retain about-page SEO',()=>{
 assert.match(about,/rel="canonical" href="https:\/\/pelakauto\.ir\/about\/"/);
 assert.match(about,/"@type":"AboutPage"/);
 assert.match(about,/data-feature="pelak-map"[^]*?نسخه وب در دسترس[^]*?نسخه وب پلاک‌مپ برای جستجوی مقصد و انتخاب مبدأ و مقصد[^]*?href="\/pelak-map\/"/);
 assert.match(about,/data-feature="pelak-food"[^]*?آزمایشی[^]*?ثبت سفارش، ارسال واقعی و پرداخت هنوز فعال نیستند/);
 assert.match(about,/data-feature="pelak-taxi"[^]*?آزمایشی[^]*?درخواست سفر، تخصیص راننده و پرداخت واقعی هنوز فعال نیستند/);
 assert.match(about,/href="\/#pelakStage9Tabs"/);
 assert.match(about,/خرید آگاهانه و امن/);
 assert.equal((about.match(/<script/g)||[]).length,1,'no extra script or network dependency');
 assert.match(css,/\.intro-header \{ background:#fff;/);
});
