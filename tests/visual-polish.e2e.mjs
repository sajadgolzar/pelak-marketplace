import assert from 'node:assert/strict';
import { mkdir } from 'node:fs/promises';
import { chromium, firefox } from 'playwright';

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
  const stage9=page.locator('#pelakStage9Tabs .pelak-stage9-tab[data-service]');
  assert.equal(await stage9.count(),4,label+': four service entry points');
  assert.equal(await stage9.nth(0).getAttribute('aria-current'),'page',label+': marketplace default');
  assert.deepEqual(await stage9.locator('.pelak-stage9-experimental').allTextContents(),['آزمایشی','آزمایشی']);
  const stage9Geometry=await page.locator('#pelakStage9Shell').evaluate(h=>({
    color:getComputedStyle(h).backgroundColor,
    top:h.querySelector('.navin').getBoundingClientRect().height,
    overflow:[...h.querySelectorAll('.pelak-stage9-tab[data-service]')].some(b=>b.scrollWidth>b.clientWidth+1)
  }));
  assert.equal(stage9Geometry.color,'rgb(255, 255, 255)',label+': compact white header');
  const logo=page.locator('#pelakStage9Shell .pelak-big-wordmark img');
  await logo.evaluate(img=>img.decode());
  assert.match(await logo.getAttribute('src'),/pelak-wordmark-original-turquoise-20261231\.png$/);
  assert.equal(await logo.evaluate(img=>getComputedStyle(img).backgroundColor),'rgb(232, 247, 250)',label+': turquoise wordmark on light frame');
  assert.equal(await stage9.nth(0).evaluate(b=>getComputedStyle(b).backgroundColor),'rgb(234, 248, 250)',label+': selected service in turquoise');
  assert.equal(await stage9.nth(0).evaluate(b=>getComputedStyle(b).color),'rgb(9, 108, 128)',label+': readable active service label');
  assert.ok(stage9Geometry.top>=42&&stage9Geometry.top<=48&&!stage9Geometry.overflow,label+': compact header geometry');
  for(const [i,key] of [[1,'taxi'],[2,'food']]){
    await stage9.nth(i).click();
    assert.equal(await stage9.nth(i).getAttribute('aria-pressed'),'true');
    assert.equal(await stage9.nth(0).getAttribute('aria-pressed'),'false');
    assert.ok(await page.locator('#pelakServicePanel-'+key).isVisible());
    assert.ok(await page.locator('#pelakQuickQuery').isVisible(),label+': original marketplace remains available');
  }
  await page.locator('#pelakLocationBar .pelak-location-trigger').waitFor({state:'attached',timeout:15000});
  const mapLink=stage9.nth(3);
  assert.equal(await mapLink.getAttribute('id'),'pelakStage9MapOpen');
  assert.equal(await page.locator('#pelakServicePanel-map').count(),0,label+': no intermediary panel');
  assert.equal(await mapLink.evaluate(e=>e.tagName),'A',label+': use an accessible native link');
  assert.equal(await mapLink.getAttribute('href'),'/pelak-map/',label+': independent routing destination');
  assert.equal(await page.locator('#pelakLocationDialog').count(),0,label+': MAP tab does not open ad geography');
  // The actual independent MAP engine is separately hosted on Tehran. For this
  // static source browser test, record the real navigation with a local fixture.
  await page.route('**/pelak-map/',r=>r.fulfill({contentType:'text/html',body:'<!doctype html><html lang="fa"><main id="map-route-fixture">PELAK MAP navigation fixture</main></html>'}));
  await mapLink.click();await page.waitForURL(u=>u.pathname==='/pelak-map/');await page.locator('#map-route-fixture').waitFor();
  await page.goBack({waitUntil:'domcontentloaded'});await page.locator('html.pelak-approved-ui').waitFor({state:'attached',timeout:15000});
  await stage9.nth(0).click();
  // Verify separate ad-geography entry remains usable from its own toolbar.
  await page.locator('#pelakLocationBar .pelak-location-trigger').click();
  await page.locator('#pelakLocationDialog').waitFor({state:'visible',timeout:15000});
  await page.locator('#pelakLocationDialog .pelak-location-dialog-head button').click();
  assert.equal(await stage9.nth(0).getAttribute('aria-current'),'page',label+': return to marketplace');

  const tools = page.locator('#pelakApprovedTools .pelak-tool-grid');
  assert.equal(await tools.locator(':scope > :is(a,button):visible').count(), 5, label + ': five visible tools; one virtual business hub');
  assert.equal(await tools.evaluate(el=>getComputedStyle(el).gridTemplateColumns.trim().split(/\s+/).length),width<=760?3:5,label+': fixed tool columns after stylesheet activation');
  assert.equal(await page.locator('main [data-pelak-explore-preview], main #pelak-price-shortcut').count(), 0, label + ': no duplicate homepage shortcuts');
  for(const href of ['/radar.html','/prices/','/car-price','/comparisons/','/businesses/?register=1']){
    assert.ok(await tools.locator('a[href="'+href+'"]').isVisible(), label + ': visible '+href);
  }
  assert.equal(await tools.locator('#pelakHomeBusinessRegister[href="/businesses/?register=1"]').count(),1,label+': single virtual business hub');assert.equal(await tools.locator('a[href="/showrooms/"]').count(),0,label+': no duplicate showroom shortcut');
  assert.equal(await tools.locator('button[data-pelak-view="search"]').isVisible(),false,label+': no duplicate search control in tools');
  assert.ok(await page.locator('#pelakCompactFilterToggle').isVisible(),label+': shared compact filters visible');
  assert.equal(await page.locator('.pelak-sort-row button').count(),3);
  assert.equal(await page.locator('.pelak-sort-row [data-sort="newest"]').isVisible(),false,label+': sort is collapsed in shared filters');
  assert.ok(await page.locator('#pelakHomeFreeListing').isVisible(), label + ': free listing stays by search');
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
  assert.equal(await page.locator('.pelak-shortcuts').isVisible(), false, label + ': legacy shortcuts not duplicated onscreen');
  for (const view of ['listings','sell','search','mine']){
    assert.equal(await page.locator('.pelak-shortcuts button[data-pelak-view="'+view+'"]').count(), 1, label + ': legacy route retained '+view);
  }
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
  const businessMenu=page.locator('#pelakMenuItems a[href="/businesses/?register=1"]');assert.equal(await businessMenu.count(),1,label+': unified register link retained');assert.ok(await businessMenu.isVisible(),label+': unified register link in business group');assert.ok(await page.locator('#pelakMenuItems a[href="/businesses/"]').isVisible(),label+': public business directory in menu');
  await page.locator('#pelakCloseMenu').click();

  await page.locator('#pelakCompactFilterToggle').click();
  const allFilter=page.locator('#pelakAllFilterDialog');await allFilter.waitFor({state:'visible'});
  assert.deepEqual(await allFilter.locator('option').evaluateAll(nodes=>nodes.map(n=>n.value)),['all','auto','property','services','newspaper'],label+': usable All filters without backend');
  assert.equal(await page.locator('#pelakVehicleFilterDialog').count(),0,label+': no wrong vehicle filter on default All');
  assert.ok(await allFilter.locator('.pelak-all-filter-area').isVisible(),label+': location control is available');
  await allFilter.getByRole('button',{name:'بستن',exact:true}).click();await allFilter.waitFor({state:'detached'});
  // The specialist controls are specific to vehicle listings, not All.
  await page.goto('http://127.0.0.1:8765/?pelakCategory=auto',{waitUntil:'domcontentloaded',timeout:60000});
  await page.locator('html.pelak-approved-ui').waitFor({state:'attached',timeout:15000});
  await page.locator('#pelakCompactFilterToggle').click();
  const filterDialog=page.locator('#pelakVehicleFilterDialog');await filterDialog.waitFor({state:'visible'});
  assert.ok(await filterDialog.locator('.pelak-sort-row [data-sort="newest"]').isVisible(),label+': real sort control remains accessible');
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
  await filterDialog.getByRole('button',{name:'بستن',exact:true}).click();
  await filterDialog.waitFor({state:'detached'});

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
  for(const href of ['/prices/','/car-price','/ios.html','/android.html','/ads/','/import-cost/','/sell-car/','/about/','/car-guide/']){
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
  assert.ok(await auth.locator('#phoneAuth').isVisible(),label+': SMS remains the default sign-in method');
  await auth.locator('#emailTab').click();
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

async function testSlowSdk() {
  const context = await browser.newContext({ viewport: {width:390,height:844}, isMobile:true, hasTouch:true, locale:'fa-IR' });
  const page = await context.newPage();
  let requests = 0;
  try {
    await page.route('**/*', async route => {
      const url = new URL(route.request().url());
      if (url.hostname !== '127.0.0.1' && url.hostname !== 'localhost') return route.abort();
      if (url.pathname === '/vendor/supabase.js') {
        requests++;
        // Previously the SDK was removed after 8 seconds, even if it was still downloading.
        await new Promise(resolve => setTimeout(resolve, 9500));
      }
      return route.continue();
    });
    await page.goto('http://127.0.0.1:8765/', {waitUntil:'domcontentloaded',timeout:60000});
    await page.locator('#pelakMenuTrigger').click({timeout:15000});
    assert.equal(await page.locator('#pelakDrawer').getAttribute('aria-hidden'),'false','slow SDK: menu opens independently');
    await page.locator('#pelakCloseMenu').click();
    assert.equal(await page.getByText('فعلاً آگهی منتشرشده‌ای برای نمایش وجود ندارد.',{exact:false}).count(),0,'slow SDK: never claim an empty database before a successful fetch');
    await page.waitForFunction(()=>typeof window.supabase?.createClient==='function',{},{timeout:25000});
    assert.equal(requests,1,'slow SDK: first download allowed to complete');
    console.log('Slow SDK: menu independent and delayed SDK loaded');
  } finally { await context.close(); }
}

async function testDelayedShellGeometry() {
  const context=await browser.newContext({viewport:{width:390,height:844},isMobile:true,hasTouch:true,locale:'fa-IR',serviceWorkers:'block'});
  const page=await context.newPage();
  try {
    await page.route('**/*',async route=>{
      const url=new URL(route.request().url());
      if(url.hostname!=='127.0.0.1')return route.abort();
      if(url.pathname==='/pelak-approved-ui.js')await new Promise(r=>setTimeout(r,3400));
      if(url.pathname==='/api/public-feed')return route.fulfill({contentType:'application/json',body:JSON.stringify({v:1,snapshot:new Date().toISOString(),rows:[],hasMore:false})});
      return route.continue();
    });
    await page.goto('http://127.0.0.1:8765/',{waitUntil:'commit'});
    await page.locator('html.pelak-site-fallback').waitFor({state:'attached',timeout:12000});
    assert.equal(await page.locator('#pelak-site-startup').count(),0,'normal website has no startup overlay');
    await page.locator('#pelakMenuTrigger').waitFor({state:'visible',timeout:5000});
    assert.equal(await page.locator('html.pelak-site-layout-pending').count(),0,'normal website never hides the body');
    const geometry=()=>page.evaluate(()=>{
      const header=document.querySelector('header.nav.pelak-premium-header .navin').getBoundingClientRect();
      const tools=document.querySelector('#pelakApprovedTools').getBoundingClientRect();
      return {header:header.height,tools:tools.height,overflow:document.documentElement.scrollWidth-innerWidth};
    });
    const early=await geometry();
    assert.equal(await page.locator('footer.foot > .pv-footer-compact').count(),1,'final footer is already in server HTML');
    assert.equal(await page.locator('footer.foot > .wrap:not(.pv-footer-compact)').count(),0,'no old footer shell');
    assert.ok(early.tools>40,'fallback tools remain visible');
    assert.equal(early.overflow,0,'fallback fits narrow viewport');
    await page.locator('html.pelak-approved-ui').waitFor({state:'attached',timeout:12000});
    const final=await geometry();
    assert.ok(Math.abs(early.header-final.header)<=5,'header keeps height through delayed UI');
    assert.ok(Math.abs(early.tools-final.tools)<=8,'tool grid keeps height through delayed UI');
    assert.equal(final.overflow,0,'final fits narrow viewport');
    console.log('Delayed shell geometry:',JSON.stringify({early,final}));
  }finally{await context.close();}
}

async function testMissingUiAssets() {
  const context = await browser.newContext({viewport:{width:360,height:740},isMobile:true,hasTouch:true,locale:'fa-IR',serviceWorkers:'block'});
  const page = await context.newPage();
  try {
    await page.route('**/*', route => {
      const url = new URL(route.request().url());
      if (url.hostname !== '127.0.0.1' && url.hostname !== 'localhost') return route.abort();
      if (/pelak-(approved-ui|visual-polish)\.(js|css)$/.test(url.pathname)) return route.abort();
      return route.continue();
    });
    await page.goto('http://127.0.0.1:8765/',{waitUntil:'domcontentloaded',timeout:60000});
    const trigger=page.locator('#pelakMenuTrigger'),drawer=page.locator('#pelakDrawer');
    await trigger.tap({timeout:20000});
    assert.equal(await drawer.getAttribute('aria-hidden'),'false','missing UI assets: touch opens menu');
    assert.ok(await drawer.isVisible(),'missing UI assets: drawer is visible');
    await page.locator('#pelakCloseMenu').tap();
    assert.equal(await drawer.getAttribute('aria-hidden'),'true','missing UI assets: touch closes menu');
    await page.locator('footer.foot').scrollIntoViewIfNeeded();
    const geometry=await page.evaluate(()=>{
      const footer=document.querySelector('footer.foot'),r=footer.getBoundingClientRect();
      return {display:getComputedStyle(footer).display,tail:Math.max(0,document.documentElement.scrollHeight-(r.bottom+scrollY))};
    });
    assert.notEqual(geometry.display,'none','missing UI assets: mobile browser footer visible');
    assert.ok(geometry.tail<=20,'missing UI assets: unexpected trailing page space '+geometry.tail);
    console.log('Missing UI assets: touch menu and footer checks passed');
  } finally {await context.close();}
}

async function testFirefoxMobile(blockUi) {
  const engine=await firefox.launch({headless:true});
  try {
    const context=await engine.newContext({viewport:{width:360,height:740},locale:'fa-IR',serviceWorkers:'block',hasTouch:true});
    const page=await context.newPage();
    await page.route('**/*',route=>{
      const url=new URL(route.request().url());
      if(url.hostname!=='127.0.0.1'&&url.hostname!=='localhost')return route.abort();
      if(blockUi&&/pelak-(approved-ui|visual-polish)\.(js|css)$/.test(url.pathname))return route.abort();
      return route.continue();
    });
    await page.goto('http://127.0.0.1:8765/',{waitUntil:'domcontentloaded',timeout:60000});
    const label='Firefox mobile viewport '+(blockUi?'missing UI files':'normal');
    if(!blockUi)await page.locator('html.pelak-approved-ui').waitFor({state:'attached',timeout:15000});
    const trigger=page.locator('#pelakMenuTrigger'),drawer=page.locator('#pelakDrawer');
    await trigger.click({timeout:20000});
    assert.equal(await drawer.getAttribute('aria-hidden'),'false',label+': opens');
    assert.ok(await drawer.isVisible(),label+': visible drawer');
    await page.locator('#pelakCloseMenu').click();
    assert.equal(await drawer.getAttribute('aria-hidden'),'true',label+': closes');
    const footer=page.locator('footer.foot');
    await footer.scrollIntoViewIfNeeded();
    assert.ok(await footer.isVisible(),label+': footer visible');
    const tail=await page.evaluate(()=>Math.max(0,document.documentElement.scrollHeight-(document.querySelector('footer.foot').getBoundingClientRect().bottom+scrollY)));
    assert.ok(tail<=20,label+': trailing blank area '+tail);
    if(!blockUi){
      const summary=footer.locator('.pv-footer-more summary');
      await summary.click();
      assert.equal(await footer.locator('.pv-footer-more').getAttribute('open'),'',label+': footer accessible');
      await summary.click();
    }
    console.log(label+': passed');
    await context.close();
  } finally {await engine.close();}
}

async function testNews(width) {
  const page = await browser.newPage({ viewport: { width, height: 900 } });
  try {
    await page.route('**/*', route => new URL(route.request().url()).hostname === '127.0.0.1' ? route.continue() : route.abort());
    await page.goto('http://127.0.0.1:8765/', { waitUntil: 'domcontentloaded' });
    const news = page.locator('.pelak-news-banner');
    assert.equal(await news.count(), 0, 'home must contain no news banner');
    assert.ok(await page.locator('a[href="/news/"]').evaluateAll(links => links.length > 0 && links.every(link => !!link.closest('#pelakDrawer'))), 'news link exists only inside the menu');
    await page.locator('#pelakMenuTrigger').click();
    const group = page.locator('#pelakMenuItems [data-pelak-menu-group="knowledge"]');
    if (await group.getAttribute('aria-expanded') === 'false') await group.click();
    const menuLink = page.locator('#pelakMenuItems a[href="/news/"]');
    await menuLink.waitFor({state:'visible', timeout:5000});
    assert.equal(await menuLink.innerText(), 'آخرین اخبار خودرویی');
    await menuLink.click();
    await page.waitForURL('**/news/');
    assert.equal(await page.locator('h1').innerText(), 'آخرین اخبار خودرویی');
    assert.equal(await page.locator('link[rel="canonical"]').getAttribute('href'), 'https://pelakauto.ir/news/');
    assert.ok(await page.locator('article time[datetime]').count());
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
    const slug = await page.locator('article[id]').first().getAttribute('id');
    assert.ok(slug);
    await page.goto('http://127.0.0.1:8765/news/#'+slug, { waitUntil: 'domcontentloaded' });
    await page.waitForURL('**/news/#*');
    assert.equal(await page.locator('article:target a[href^="https://"]').count(), 1);
    console.log(width + 'px PELAK news menu-only, archive, source and deep-link passed.');
  } finally { await page.close(); }
}

try {
  await testNews(320);
  await testNews(390);
  await testNews(1365);
  await testFirefoxMobile(false);
  await testFirefoxMobile(true);
  await testMissingUiAssets();
  await testDelayedShellGeometry();
  await testSlowSdk();
  await testViewport(390, 844, 'mobile');
  await testViewport(1365, 900, 'desktop');
  console.log('PELAK visual UI tests passed.');
} finally {
  await browser.close();
}
