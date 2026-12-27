import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const read = path => readFileSync(new URL('../' + path, import.meta.url), 'utf8');
const estimator = read('car-price.html');
const sell = read('sell-car/index.html');

test('valuation search snippet matches a single explicit heading and canonical URL', () => {
  assert.match(estimator, /<title>تخمین قیمت خودرو کارکرده \| محاسبه آنلاین قیمت ماشین \| پلاک<\/title>/);
  assert.equal((estimator.match(/<h1\b/g) || []).length, 1);
  assert.match(estimator, /<h1>تخمین قیمت خودرو کارکرده<\/h1>/);
  assert.equal((estimator.match(/rel="canonical"/g) || []).length, 1);
  assert.match(estimator, /rel="canonical" href="https:\/\/pelakauto\.ir\/car-price"/);
  assert.match(estimator, /property="og:url" content="https:\/\/pelakauto\.ir\/car-price"/);
});

test('valuation still exposes form, price qualification and optional seller path', () => {
  for (const id of ['price-form', 'range', 'market-status', 'result', 'sell-after-valuation']) {
    assert.equal((estimator.match(new RegExp('id="' + id + '"', 'g')) || []).length, 1, id);
  }
  assert.match(estimator, /قیمت پایه بیش از ۷۲ ساعت برای محاسبه استفاده نمی‌شود/);
  assert.match(estimator, /href="\/sell-car\/">ثبت رایگان آگهی فروش خودرو/);
  assert.match(estimator, /href="\/prices\/history\/">نمودار تاریخچه قیمت خودرو صفر/);
});

test('seller guide links back to canonical valuation and keeps existing registration flow', () => {
  assert.match(sell, /href="\/car-price">ابزار رایگان تخمین قیمت خودرو کارکرده/);
  assert.match(sell, /rel="canonical" href="https:\/\/pelakauto\.ir\/sell-car\/"/);
  assert.equal((sell.match(/href="\/\?pelakView=sell"/g) || []).length, 2);
});

test('recently revised 207 and Dena keep their canonical, calculator and data source', () => {
  for (const slug of ['peugeot-207', 'dena-plus']) {
    const html = read('prices/' + slug + '/index.html');
    assert.ok(html.includes('href="https://pelakauto.ir/prices/' + slug + '/"'));
    assert.match(html, /href="\/car-price\?model=[^"]+" class="button">تخمین قیمت کارکردهٔ همین مدل/);
    assert.equal((html.match(/<!--MARKET_START-->/g) || []).length, 1);
    assert.match(html, /https:\/\/www\.hamrah-mechanic\.com\/carprice\//);
  }
});
