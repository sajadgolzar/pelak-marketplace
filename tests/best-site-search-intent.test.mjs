import assert from 'node:assert/strict';
import test from 'node:test';
import {readFileSync} from 'node:fs';

const read = path => readFileSync(path, 'utf8');
const pages = [
  ['about/index.html', '/about/', 'best-classifieds-title'],
  ['sell-car/index.html', '/sell-car/', 'best-car-sale-site'],
  ['car-price.html', '/car-price', 'valuation-guide'],
];
const sitemap = read('sitemap.xml');

test('best-site search intent is answered on existing canonical, indexable pages', () => {
  for (const [file, route, heading] of pages) {
    const content = read(file);
    assert.ok(content.includes('rel="canonical" href="https://pelakauto.ir' + route + '"'));
    assert.ok(content.includes('id="' + heading + '"'));
    assert.match(content, /بهترین سایت/);
    assert.doesNotMatch(content, /name="robots"[^>]*noindex/i);
    assert.ok(sitemap.includes('<loc>https://pelakauto.ir' + route + '</loc><lastmod>2027-01-01</lastmod>'));
  }
});

test('about metadata is consistent, claims are framed as guidance, and real category destinations exist', () => {
  const html = read('about/index.html');
  const title = html.match(/<title>([^<]+)<\/title>/)[1];
  const description = html.match(/<meta name="description" content="([^"]+)"/)[1];
  const graph = JSON.parse(html.match(/<script type="application\/ld\+json">([^<]+)<\/script>/)[1])['@graph'];
  const page = graph.find(entry => entry['@type'] === 'AboutPage');
  assert.equal(page.name, title);
  assert.equal(page.description, description);
  assert.ok(html.includes('property="og:title" content="' + title + '"'));
  assert.ok(html.includes('property="og:description" content="' + description + '"'));
  const section = html.split('aria-labelledby="best-classifieds-title"')[1].split('</section>')[0];
  for (const route of ['/all/', '/ads/', '/property/', '/motorcycles/', '/businesses/', '/services/', '/newspaper/', '/tools/', '/prices/', '/car-price', '/sell-car/']) {
    assert.ok(section.includes('href="' + route + '"'), route);
  }
  assert.match(section, /بهترین سایت برای همه یکسان نیست/);
  assert.doesNotMatch(section, /پلاک بهترین|رتبه اول|تضمین فروش/);
  assert.equal((html.match(/<script/g) || []).length, 1);
});
