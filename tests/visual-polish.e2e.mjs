import assert from 'node:assert/strict';
import { mkdir } from 'node:fs/promises';
import { chromium } from 'playwright';

const browser = await chromium.launch({ headless: true });
await mkdir('ui-screenshots', { recursive: true });

async function testViewport(width, height, label) {
  const context = await browser.newContext({
    viewport: { width, height },
    deviceScaleFactor: 1,
    isMobile: width < 600,
    hasTouch: width < 600,
    locale: 'fa-IR'
  });
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', (error) => errors.push(error.stack || error.message));
  // Preserve the local page and static assets, but don't trigger live Supabase reads.
  await page.route('**/*', async (route) => {
    const url = new URL(route.request().url());
    if (url.hostname === '127.0.0.1' || url.hostname === 'localhost') {
      await route.continue();
    } else {
      await route.abort();
    }
  });
  await page.goto('http://127.0.0.1:8765/', {
    waitUntil: 'domcontentloaded', timeout: 60000
  });
  await page.locator('html.pelak-approved-ui').waitFor({ state: 'attached', timeout: 15000 });
  await page.locator('#pelakApprovedTools').waitFor({ state: 'visible', timeout: 15000 });
  assert.equal(await page.locator('#pelakApprovedTools .pelak-tool-grid a').count(), 4, label + ': four approved tools');
  for(const href of ['/radar.html','/prices/','/car-price','/comparisons/']){
    assert.ok(await page.locator('#pelakApprovedTools a[href="'+href+'"]').isVisible(), label + ': visible '+href);
  }
  assert.ok(await page.locator('.pelak-header-account').isVisible(), label + ': account access');
  assert.ok(await page.locator('#pelakQuickQuery').isVisible(), label + ': search access');
  assert.equal(await page.locator('.pelak-sales-banner').count(), 0, label + ': removed banner');
  assert.equal(await page.locator('.pelak-search-symbol').isVisible(), false, label + ': duplicate search icon removed');
  assert.ok(await page.locator('#pelakQuickSubmit').isVisible(), label + ': search button retained');
  assert.equal(await page.locator('#pelakNextOpen').isVisible(), false, label + ': old tools shortcut removed');
  assert.equal(await page.locator('#pelakResumeSearch').isVisible(), false, label + ': duplicate recent shortcut removed');
  const recent = page.locator('.pelak-next-search');
  assert.equal(await recent.isVisible(), false, label + ': recent searches initially hidden');
  await page.locator('#pelakQuickQuery').click();
  assert.ok(await recent.isVisible(), label + ': recent searches visible on focus');
  assert.equal(await recent.locator('details').getAttribute('open'), '', label + ': recent searches expanded');
  await page.locator('#pelakQuickQuery').press('Escape');
  assert.equal(await recent.isVisible(), false, label + ': Escape closes recent searches');
  await page.locator('#pelakQuickQuery').click();
  await page.locator('#pelakApprovedTools h2').click();
  assert.equal(await recent.isVisible(), false, label + ': outside click closes recent searches');
  const mobile = width <= 760;
  assert.equal(await page.locator('#pelakPwaBottomNav').isVisible(), mobile, label + ': mobile navigation');
  if(mobile) assert.equal(await page.locator('#pelakPwaBottomNav button').count(), 5);
  const shortcuts = await page.locator('.pelak-shortcuts > button.pv-shortcut').count();
  assert.equal(shortcuts, 6, label + ': legacy shortcut handlers retained');
  assert.equal(await page.locator('.pelak-shortcuts > button.pv-shortcut .pv-shortcut-icon').count(), 6);
  await page.locator('#pelakMenuTrigger').click();
  assert.equal(await page.locator('#pelakDrawer').getAttribute('aria-hidden'), 'false',
    label + ': menu should open');
  const groups = page.locator('#pelakMenuItems > .pelak-menu-group-title[data-pv-collapsible="1"]');
  assert.ok((await groups.count()) >= 3, label + ': menu needs accessible grouped categories');
  const secondGroup = groups.nth(1);
  assert.equal(await secondGroup.getAttribute('aria-expanded'), 'false',
    label + ': secondary groups start collapsed');
  await secondGroup.click();
  assert.equal(await secondGroup.getAttribute('aria-expanded'), 'true',
    label + ': menu groups can expand');
  await page.locator('#pelakCloseMenu').click();

  await page.locator('.pelak-filter-chips button[data-status="filter"]').click();
  const showMore = page.locator('.pv-search-expand-button');
  assert.ok(await showMore.isVisible(), label + ': specialist filters control exists');
  assert.equal(await page.locator('#engineMinFilter').isVisible(), false,
    label + ': specialist filters start collapsed');
  await showMore.click();
  assert.equal(await page.locator('#engineMinFilter').isVisible(), true,
    label + ': specialist filters can be expanded');
  await showMore.click();
  assert.equal(await page.locator('#engineMinFilter').isVisible(), false,
    label + ': specialist filters can be collapsed again');

  const footer = page.locator('footer.foot .pv-footer-compact');
  assert.equal(await footer.count(),1,label+': compact footer');
  const more=footer.locator('.pv-footer-more');
  assert.ok(await more.locator('summary').isVisible(),label+': extra links control visible');
  assert.equal(await more.getAttribute('open'),null,label+': extra links start collapsed');
  assert.ok(await footer.locator('button[data-pv-view="support"]').isVisible());
  assert.ok(await footer.locator('button[data-pv-view="about"]').isVisible());
  assert.equal(await footer.locator('button[data-pv-view="sell"]').isVisible(),false);
  assert.ok(await footer.locator('#pelakPlatformFooter > button').isVisible(),label+': web update access preserved');
  const compactHeight=await footer.evaluate(el=>el.getBoundingClientRect().height);
  console.log(label+': compact footer height '+compactHeight+'; children '+JSON.stringify(await footer.evaluate(el=>Array.from(el.children).map(n=>({tag:n.tagName,id:n.id,className:n.className,height:n.getBoundingClientRect().height,display:getComputedStyle(n).display})))));
  assert.ok(compactHeight<=235,label+': footer height '+compactHeight);
  assert.equal(await footer.locator(':scope > a').count(),0,label+': late-added links grouped in disclosure');
  await more.locator('summary').click();
  for(const href of ['/prices/','/car-price','/ios.html','/android.html','/ads/','/import-cost/','/sell-car/','/showrooms/','/about/','/car-guide/']){
    assert.ok(await more.locator('a[href="'+href+'"]').first().isVisible(),label+': original link '+href);
  }
  await more.locator('summary').click();
  assert.equal(await more.getAttribute('open'),null,label+': extra links close again');
  assert.equal(await page.locator('footer.foot .pv-footer-links button').count(), 4,
    label + ': quick footer navigation should have four destinations');
  assert.equal(await page.locator('footer.foot #pelakPlatformFooter .pelak-platform-choice').count(), 2,
    label + ': show only Android and iOS download options');
  assert.ok((await page.locator('footer.foot .pv-footer-about small').innerText()).includes('PELAK'),
    label + ': footer should not show internal backend details');

  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth);
  console.log(label + ': horizontal-overflow=' + overflow + 'px, shortcuts=' + shortcuts);
  assert.ok(overflow <= 12, label + ': unexpected page-wide horizontal overflow');
  if(mobile) await page.locator('#pelakPwaBottomNav button[data-route="listings"]').click();
  else {await page.locator('#pelakMenuTrigger').click(); await page.locator('#pelakMenuItems button[data-target="listings"]').first().click();}
  assert.ok(await page.locator('#pelakApprovedTools').isVisible());
  const headerAccount=page.locator('.pelak-header-account');
  if(mobile){
    await page.locator('#pelakPwaBottomNav button[data-route="account"]').click();
    assert.ok(await page.locator('#pelakPwaAccount').isVisible(),label+': bottom account menu preserved');
    await page.locator('#pelakPwaBottomNav button[data-route="listings"]').click();
  }
  assert.ok((await headerAccount.getAttribute('aria-label')).includes('ورود'),label+': guest login label');
  await headerAccount.click();
  if(mobile)assert.equal(await page.locator('#pelakPwaAccount').isVisible(),false,label+': header guest bypasses account menu');
  const auth=page.locator('#authPanel');
  await auth.waitFor({state:'visible'});
  assert.ok(await auth.locator('#email').isVisible(),label+': email field retained');
  assert.ok(await auth.locator('#password').isVisible(),label+': password field retained');
  assert.ok(await auth.locator('#loginBtn').isVisible());
  assert.ok(await auth.locator('#signupBtn').isVisible());
  assert.ok(await auth.locator('#pelakForgotPassword').isVisible());
  assert.ok(await auth.locator('#pelakRememberEmail').isVisible());
  assert.equal(await auth.locator('#pelakEmailOtpPanel').isVisible(),false,label+': OTP starts hidden');
  await auth.locator('#togglePassword').click();
  assert.equal(await auth.locator('#password').getAttribute('type'),'text');
  await auth.locator('#togglePassword').click();
  assert.equal(await auth.locator('#password').getAttribute('type'),'password');
  await auth.locator('#phoneTab').click();
  assert.ok(await auth.locator('#phoneAuth').isVisible(),label+': phone method still accessible');
  await auth.locator('#emailTab').click();
  assert.ok(await auth.locator('#emailAuth').isVisible());
  await page.screenshot({path:'ui-screenshots/'+label+'-auth.png',fullPage:true,animations:'disabled'});
  await page.evaluate(()=>window.pelakNavigate('listings'));
  await page.screenshot({
    path: 'ui-screenshots/' + label + '-home.png',
    fullPage: true, animations: 'disabled'
  });
  assert.ok(!errors.some(x=>x.includes('NotFoundError') || x.includes("Cannot read properties of null (reading 'auth')")), label + ': initialization errors: '+errors.join(' | '));
  if (errors.length) console.log(label + ': blocked-external page errors: ' + errors.slice(0, 4).join(' | ').slice(0, 6000));
  await context.close();
}

try {
  await testViewport(390, 844, 'mobile');
  await testViewport(1365, 900, 'desktop');
  console.log('PELAK visual UI tests passed.');
} finally {
  await browser.close();
}
