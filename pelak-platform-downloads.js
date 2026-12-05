/* PELAK platform chooser — isolated UI enhancement, no Auth/Supabase changes. */
(function () {
  'use strict';
  function init() {
    const apps = document.getElementById('apps');
    const actions = apps && apps.querySelector('.app-actions');
    const footer = document.querySelector('footer.foot .wrap');
    const menu = document.getElementById('pelakMenuItems');
    const menuButton = menu && menu.querySelector('button[data-target="apps"]');
    if (!apps || !actions || !footer || !menuButton || document.getElementById('pelakPlatformFooter')) return;
    const apk = './android.html';
    const logo = {
      android: '<svg viewBox="0 0 24 24" role="img" focusable="false"><path d="M6.6 7.7 4.9 4.8M17.4 7.7l1.7-2.9" stroke="#3DDC84" stroke-width="1.3" stroke-linecap="round"/><path d="M5 11a7 7 0 0 1 14 0Z" fill="#3DDC84"/><rect x="5" y="11.7" width="14" height="7.2" rx="1.2" fill="#3DDC84"/><rect x="2.3" y="11.7" width="2" height="7" rx="1" fill="#3DDC84"/><rect x="19.7" y="11.7" width="2" height="7" rx="1" fill="#3DDC84"/><path d="M8 18v3M16 18v3" stroke="#3DDC84" stroke-width="2" stroke-linecap="round"/><circle cx="9" cy="9" r=".7" fill="#0D3247"/><circle cx="15" cy="9" r=".7" fill="#0D3247"/></svg>',
      ios: '<svg viewBox="0 0 24 24" role="img" focusable="false"><path fill="currentColor" d="M16.8 12.4c0-2 1.7-3 1.8-3.1-.9-1.4-2.2-1.6-2.7-1.7-1.2-.1-2.4.8-3 .8-.7 0-1.7-.8-2.8-.8-1.5.1-2.9.9-3.6 2.2-1.6 2.7-.4 6.6 1.1 8.8.7 1.1 1.6 2.3 2.8 2.2 1.1 0 1.5-.7 2.9-.7 1.3 0 1.6.7 2.8.7 1.3 0 2.1-1.1 2.8-2.2.9-1.3 1.3-2.5 1.3-2.6-.1 0-2.4-.9-2.4-3.8zM14.7 5.6c.6-.8 1-1.9.9-2.9-1 0-2.1.6-2.7 1.4-.6.7-1.1 1.8-1 2.8 1.1.1 2.1-.5 2.8-1.3z"/></svg>'
    };
    const i18n = {
      fa: {title:'دریافت پلاک برای گوشی',desc:'نسخهٔ اندروید را دانلود کن یا راهنمای نصب پلاک روی آیفون را ببین.',android:'اندروید',androidNote:'دریافت نسخه آزمایشی جدید',ios:'آی‌او‌اس',iosNote:'راهنمای نصب روی آیفون',footer:'دریافت اپلیکیشن پلاک',iosTitle:'پلاک روی آیفون',iosGuide:'در Safari همین وب‌سایت را باز کن، روی Share (اشتراک‌گذاری) بزن و Add to Home Screen (افزودن به صفحه اصلی) را انتخاب کن. اپ بومی iOS هنوز منتشر نشده است.',close:'بستن'},
      en: {title:'Get PELAK on your phone',desc:'Choose your platform. Android APK is a preview; no native iOS app has been released.',android:'Android',androidNote:'Latest native APK · Preview',ios:'iOS',iosNote:'iPhone install guide',footer:'Get PELAK',iosTitle:'PELAK on iPhone',iosGuide:'Open this website in Safari, tap Share, then Add to Home Screen. A native iOS app has not been released.',close:'Close'},
      ar: {title:'احصل على بلاك لهاتفك',desc:'اختر نسختك. تطبيق أندرويد تجريبي؛ تطبيق iOS الأصلي غير متاح بعد.',android:'أندرويد',androidNote:'أحدث نسخة APK · تجريبية',ios:'آي أو إس',iosNote:'دليل التثبيت على آيفون',footer:'تطبيق بلاك',iosTitle:'بلاك على آيفون',iosGuide:'افتح الموقع في Safari ثم اختر مشاركة ← إضافة إلى الشاشة الرئيسية. تطبيق iOS الأصلي غير متاح بعد.',close:'إغلاق'},
      ka: {title:'PELAK თქვენს ტელეფონზე',desc:'აირჩიეთ პლატფორმა. Android APK სატესტოა; iOS-ის native აპი ჯერ არ გამოსულა.',android:'Android',androidNote:'უახლესი APK · სატესტო',ios:'iOS',iosNote:'iPhone-ის ინსტრუქცია',footer:'PELAK აპლიკაცია',iosTitle:'PELAK iPhone-ზე',iosGuide:'გახსენით საიტი Safari-ში, დააჭირეთ Share-ს და აირჩიეთ Add to Home Screen. iOS-ის native აპი ჯერ არ არსებობს.',close:'დახურვა'}
    };
    const current = () => i18n[document.documentElement.lang] || i18n.fa;
    const style = document.createElement('style');
    style.id = 'pelak-platform-chooser-style';
    style.textContent = [
      '.pelak-platform-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:11px;margin:15px 0 7px;direction:rtl}',
      '.pelak-platform-choice{min-width:0;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:7px;min-height:114px;padding:13px 8px;border:1px solid #d5dee8;border-radius:15px;background:#fff;color:#10233f;text-align:center;text-decoration:none!important;font:inherit;cursor:pointer;box-sizing:border-box;transition:border-color .15s,box-shadow .15s}',
      '.pelak-platform-choice:hover,.pelak-platform-choice:focus-visible{border-color:#b69153;box-shadow:0 3px 14px #10233f17;outline-offset:2px}',
      '.pelak-platform-choice strong{font-size:14px;line-height:1.5}.pelak-platform-choice small{font-size:11px;line-height:1.6;color:#52687d}',
      '.pelak-platform-icon{width:31px;height:31px;display:inline-flex;align-items:center;justify-content:center;flex:none;color:#122f4d}',
      '.pelak-platform-icon svg{display:block;width:100%;height:100%}',
      '#apps .app-actions{display:block!important;max-width:610px}',
      '#pelakPlatformFooter{margin:19px 0 16px;padding-top:14px;border-top:1px solid #dae2ed}',
      '#pelakPlatformFooter h3{margin:0 0 12px;font-size:16px;color:inherit}',
      '#pelakPlatformFooter .pelak-platform-choice{background:#f8fafc;min-height:91px}',
      '#pelakMenuItems .pelak-platform-submenu{display:grid;gap:5px;padding:7px 10px 13px;margin:0 6px 9px;border-radius:12px;background:#eef3f8;border:1px solid #dae4ef}',
      '#pelakMenuItems .pelak-platform-submenu[hidden]{display:none!important}',
      '#pelakMenuItems .pelak-platform-submenu .pelak-platform-mini{display:flex;align-items:center;gap:10px;width:100%;padding:10px 12px;border:1px solid #dde6ee;border-radius:10px;background:#fff;color:#0f2948;text-decoration:none!important;font:inherit;font-weight:700;font-size:13px;text-align:start;cursor:pointer;box-sizing:border-box}',
      '#pelakMenuItems .pelak-platform-submenu .pelak-platform-icon{width:22px;height:22px}',
      '#pelakMenuItems button[data-target="apps"][aria-expanded="true"]{background:#e6edf5}',
      '.pelak-ios-dialog{border:0;border-radius:16px;max-width:440px;width:calc(100% - 35px);box-sizing:border-box;padding:23px;color:#10233f;direction:rtl;box-shadow:0 20px 70px #061a3640}',
      '.pelak-ios-dialog::backdrop{background:#09182a9c}',
      '.pelak-ios-dialog h3{font-size:18px;margin:0 0 12px}.pelak-ios-dialog p{font-size:14px;line-height:2;margin:0 0 15px}',
      '.pelak-ios-dialog button{border:1px solid #10233f;border-radius:10px;background:#10233f;color:white;padding:10px 20px;font:inherit;cursor:pointer}',
      '@media(max-width:600px){.pelak-platform-grid{gap:6px}.pelak-platform-choice{padding:10px 4px;min-height:105px;border-radius:11px}.pelak-platform-choice strong{font-size:12px}.pelak-platform-choice small{font-size:10px}.pelak-platform-icon{width:27px;height:27px}}'
    ].join('\n');
    document.head.appendChild(style);
    function icon(type) { return '<span class="pelak-platform-icon" aria-hidden="true">' + logo[type] + '</span>'; }
    function card(type, label, note) {
      const content = icon(type) + '<strong>' + label + '</strong><small>' + note + '</small>';
      if (type === 'android') return '<a id="pelakAndroidApkLink' + (note.indexOf('Footer') >= 0 ? 'Footer' : '') + '" class="pelak-platform-choice" data-pelak-platform="android" href="' + apk + '">' + content + '</a>';
      return '<button type="button" class="pelak-platform-choice" data-pelak-platform="' + type + '">' + content + '</button>';
    }
    const footerBox = document.createElement('section');
    footerBox.id = 'pelakPlatformFooter';
    footer.appendChild(footerBox);
    const submenu = document.createElement('div');
    submenu.id = 'pelakPlatformSubmenu';
    submenu.className = 'pelak-platform-submenu';
    submenu.hidden = true;
    menuButton.after(submenu);
    menuButton.setAttribute('aria-controls', submenu.id);
    menuButton.setAttribute('aria-expanded', 'false');
    function render() {
      const t = current();
      const grid = card('android', t.android, t.androidNote) + card('ios', t.ios, t.iosNote);
      actions.innerHTML = '<div class="pelak-platform-grid">' + grid + '</div>';
      const desc = apps.querySelector('.app-panel p');
      if (desc) desc.textContent = t.desc;
      footerBox.innerHTML = '<h3>' + t.footer + '</h3><div class="pelak-platform-grid">' + grid.replace('id="pelakAndroidApkLink"', 'id="pelakAndroidApkFooterLink"') + '</div>';
      submenu.innerHTML = [
        ['android', t.android],
        ['ios', t.ios]
      ].map(function (it) {
        const inner = icon(it[0]) + '<span>' + it[1] + '</span>';
        return it[0] === 'android'
          ? '<a class="pelak-platform-mini" data-pelak-platform="android" href="' + apk + '">' + inner + '</a>'
          : '<button type="button" class="pelak-platform-mini" data-pelak-platform="' + it[0] + '">' + inner + '</button>';
      }).join('');
    }
    render();
    // Keep this release number, the HTML marker and pelak-release.json in sync.
    const bundledWebBuild = 28;
    // The executing HTML, not a separately cached JS file, determines the installed build.
    const loadedWebBuild = Number.isInteger(window.pelakLoadedWebBuild) ? window.pelakLoadedWebBuild : null;
    const updateWords = {
      fa:['نسخه جدید پلاک آماده است.','مسیر: پلاک من ← بررسی به‌روزرسانی','به‌روزرسانی اکنون','بعداً','بررسی به‌روزرسانی سایت','نسخه پلاک به‌روز است.','بررسی نسخه ممکن نشد. اینترنت را بررسی کنید.','نسخه جدید موجود است','در حال بررسی…','انتشار نسخه‌ها هنوز هماهنگ نشده؛ دوباره بررسی کنید.','با بارگذاری نسخه جدید ممکن است تغییرات ذخیره‌نشده از بین بروند. ادامه می‌دهید؟'],
      en:['A new PELAK version is available.','My PELAK → Check for updates','Update now','Later','Check for web updates','PELAK is up to date.','Could not check the version. Check your connection.','Update available','Checking…','Release synchronization is pending; check again.','Reloading may discard unsaved changes. Continue?'],
      ar:['يتوفر إصدار جديد من بلاك.','بلاك الخاص بي ← التحقق من التحديثات','حدّث الآن','لاحقاً','التحقق من تحديثات الموقع','بلاك محدّث.','تعذر التحقق من الإصدار. تحقق من الاتصال.','يتوفر تحديث','جارٍ التحقق…','مزامنة الإصدارات لم تكتمل؛ حاول مجدداً.','قد تفقد التغييرات غير المحفوظة عند إعادة التحميل. هل تريد المتابعة؟'],
      ka:['PELAK-ის ახალი ვერსია ხელმისაწვდომია.','ჩემი PELAK → განახლების შემოწმება','განახლება ახლა','მოგვიანებით','ვებგანახლების შემოწმება','PELAK განახლებულია.','ვერსია ვერ შემოწმდა. შეამოწმეთ კავშირი.','განახლება ხელმისაწვდომია','შემოწმება…','ვერსიების სინქრონიზაცია მიმდინარეობს; სცადეთ ხელახლა.','გადატვირთვამ შესაძლოა წაშალოს შეუნახავი ცვლილებები. გააგრძელოთ?']
    };
    const tUpdate=()=>updateWords[document.documentElement.lang]||updateWords.fa;
    const installed=()=>Boolean(window.matchMedia?.('(display-mode: standalone)').matches||navigator.standalone===true);
    const mobileShell=()=>document.documentElement.classList.contains('pelak-pwa-mode');
    const updateBar=document.createElement('div');updateBar.id='pelakWebUpdateBar';updateBar.setAttribute('role','status');
    updateBar.dataset.pelakUserText='1';
    updateBar.style.cssText='display:none;position:relative;width:100%;box-sizing:border-box;max-width:520px;margin:12px auto;background:#10233f;color:#fff;border-radius:13px;padding:10px;text-align:center;line-height:1.6';
    updateBar.innerHTML='<strong id="pelakWebUpdateText" style="display:block"></strong><small id="pelakWebUpdatePath" style="display:block;margin:4px 0 8px"></small><button type="button" id="pelakWebReload" style="background:#c9a158;color:#10233f;border:0;border-radius:8px;padding:7px 12px;min-height:44px;font:inherit;font-weight:bold;cursor:pointer"></button> <button type="button" id="pelakWebDismiss" style="background:none;color:#fff;border:1px solid #ffffff80;border-radius:8px;min-height:44px;padding:6px 12px;font:inherit;cursor:pointer"></button>';
    footerBox.append(updateBar);
    const updateButton=document.createElement('button');updateButton.type='button';
    updateButton.style.cssText='margin:12px auto;display:block;border:1px solid #b69153;border-radius:10px;padding:9px 14px;background:transparent;color:inherit;font:inherit;cursor:pointer';
    footerBox.append(updateButton);
    let latest=null,busy=false,pending=null,dismissedBuild=0,dismissedUntil=0,manualVisible=false,reloading=false;
    const attemptKey='pelak.web.update.attempt.v2';
    let attempt=null;try{attempt=JSON.parse(sessionStorage.getItem(attemptKey)||'null');}catch(_){}
    const requestedBuild=Number(new URL(location.href).searchParams.get('pelakUpdate'));
    if(requestedBuild>loadedWebBuild&&!attempt){attempt={build:requestedBuild,time:Date.now()};try{sessionStorage.setItem(attemptKey,JSON.stringify(attempt));}catch(_){}}
    if(attempt&&loadedWebBuild>=attempt.build){attempt=null;try{sessionStorage.removeItem(attemptKey);}catch(_){}}
    const cooling=build=>attempt?.build===build&&Date.now()-attempt.time<5*60*1000;
    let verifiedBuild=0,verifiedAt=0;
    async function verifyHtml(build){
      if(verifiedBuild===build&&Date.now()-verifiedAt<60000)return true;
      const u=new URL('./',location.href);u.searchParams.set('_pelakVerify',String(Date.now()));
      const res=await fetch(u.href,{cache:'no-store'});if(!res.ok)return false;
      const marker=(await res.text()).match(/window\.pelakLoadedWebBuild\s*=\s*(\d+)\s*;/);
      if(Number(marker?.[1])!==build)return false;
      verifiedBuild=build;verifiedAt=Date.now();return true;
    }
    function webUpdateRelation(loaded,remote){
      if(!Number.isInteger(loaded)||!Number.isInteger(remote)||loaded<1||remote<1)return 'invalid';
      return remote>loaded?'new':remote===loaded?'current':'lagging';
    }
    function safeToOffer(){
      if(document.hidden||document.activeElement?.matches('input,textarea,select,[contenteditable=true]'))return false;
      if(document.body.classList.contains('pelak-detail-open')||document.body.classList.contains('pelak-fav-dialog-open'))return false;
      if(document.querySelector('dialog[open],.pelak-report-overlay:not([hidden]),#pelakDrawer.open'))return false;
      if(mobileShell())return ['listings','account'].includes(document.body.dataset.pelakPwaView);
      return document.getElementById('sell')?.classList.contains('hidden')!==false;
    }
    function renderState(target){
      const el=target||document.getElementById('pelakPwaUpdateState');if(!el)return;
      el.textContent=busy?tUpdate()[8]:latest&&webUpdateRelation(loadedWebBuild,latest.build)==='new'&&!cooling(latest.build)?tUpdate()[7]:'';
    }
    window.pelakRenderWebUpdateState=renderState;
    function paintUpdate(){
      const t=tUpdate();updateButton.textContent=t[4];updateBar.querySelector('#pelakWebUpdateText').textContent=t[0];
      updateBar.querySelector('#pelakWebUpdatePath').textContent=mobileShell()?t[1]:'';
      updateBar.querySelector('#pelakWebReload').textContent=t[2];updateBar.querySelector('#pelakWebDismiss').textContent=t[3];
      const accountMenu=document.querySelector('#pelakPwaAccount .pwa-account-menu');
      const inAccount=mobileShell()&&document.body.dataset.pelakPwaView==='account';
      const parent=inAccount&&accountMenu?accountMenu:footerBox;
      if(updateBar.parentElement!==parent)parent.append(updateBar);
      const available=latest&&webUpdateRelation(loadedWebBuild,latest.build)==='new';
      const snoozed=available&&dismissedBuild===latest.build&&Date.now()<dismissedUntil;
      updateBar.style.display=available&&!cooling(latest.build)&&!reloading&&(manualVisible||(!snoozed&&inAccount&&safeToOffer()))?'block':'none';
      renderState();
    }
    updateBar.querySelector('#pelakWebDismiss').addEventListener('click',()=>{dismissedBuild=latest?.build||0;dismissedUntil=Date.now()+30*60*1000;manualVisible=false;paintUpdate();});
    updateBar.querySelector('#pelakWebReload').addEventListener('click',()=>{
      if(reloading||!latest||webUpdateRelation(loadedWebBuild,latest.build)!=='new'||cooling(latest.build))return;
      if(!safeToOffer()&&!window.confirm(tUpdate()[10]))return;
      // User-initiated, cache-busted navigation. Never reload automatically or clear auth/storage.
      reloading=true;attempt={build:latest.build,time:Date.now()};try{sessionStorage.setItem(attemptKey,JSON.stringify(attempt));}catch(_){}paintUpdate();
      const url=new URL(location.href);url.searchParams.set('pelakUpdate',String(latest.build));url.searchParams.set('_v',String(Date.now()));location.replace(url.href);
    });
    async function checkWebUpdate(manual=false){
      if(pending){await pending;if(manual)return checkWebUpdate(true);return;}
      if(manual)manualVisible=true;
      busy=true;renderState();
      pending=(async()=>{
        try{
          const response=await fetch('./pelak-release.json?t='+Date.now(),{cache:'no-store'});
          if(!response.ok)throw Error('manifest');
          const info=(await response.json()).web;
          const relation=webUpdateRelation(loadedWebBuild,info?.build);
          if(relation==='invalid')throw Error('version');
          if(relation==='new'&&(cooling(info.build)||!await verifyHtml(info.build))){latest=null;manualVisible=false;if(manual)alert(tUpdate()[9]);return;}
          latest=info;
          if(relation!=='new'){manualVisible=false;if(manual)alert(relation==='current'?tUpdate()[5]:tUpdate()[9]);}
        }catch(_){latest=null;if(manual){manualVisible=false;alert(tUpdate()[6]);}}
        finally{busy=false;paintUpdate();}
      })();
      try{await pending;}finally{pending=null;}
    }
    window.pelakCheckWebUpdate=checkWebUpdate;
    updateButton.addEventListener('click',()=>checkWebUpdate(true));
    checkWebUpdate(false);
    window.setInterval(()=>{if(!document.hidden)checkWebUpdate(false);},5*60*1000);
    document.addEventListener('visibilitychange',()=>{if(!document.hidden)checkWebUpdate(false);});
    window.addEventListener('online',()=>checkWebUpdate(false));
    window.addEventListener('pelak:pwa-route',()=>{manualVisible=false;paintUpdate();});
    window.addEventListener('pelak:language-changed',()=>{paintUpdate();});
    const language=document.getElementById('pelakSiteLang');
    if(language)language.addEventListener('change',()=>setTimeout(()=>{render();footerBox.append(updateButton);paintUpdate();},0));
    // Remove only update navigation parameters after the new HTML is running.
    try{const u=new URL(location.href);if(u.searchParams.has('pelakUpdate')){u.searchParams.delete('pelakUpdate');u.searchParams.delete('_v');history.replaceState(history.state,'',u.href);}}catch(_){}
    menu.addEventListener('click', function (event) {
      if (event.target.closest('button[data-target="apps"]') !== menuButton) return;
      event.preventDefault();
      event.stopPropagation();
      submenu.hidden = !submenu.hidden;
      menuButton.setAttribute('aria-expanded', String(!submenu.hidden));
    }, true);
    function closeMenu() {
      if (!submenu.hidden) {
        submenu.hidden = true;
        menuButton.setAttribute('aria-expanded', 'false');
      }
      const close = document.getElementById('pelakCloseMenu');
      if (close && document.getElementById('pelakDrawer')?.classList.contains('open')) close.click();
    }
    function openGuide(title, instructions) {
      const t = current();
      const dialog = document.createElement('dialog');
      dialog.className = 'pelak-ios-dialog';
      const head = document.createElement('h3'); head.textContent = title;
      const body = document.createElement('p'); body.textContent = instructions;
      const close = document.createElement('button'); close.type = 'button'; close.textContent = t.close;
      close.addEventListener('click', function () { dialog.close(); });
      dialog.addEventListener('close', function () { dialog.remove(); });
      dialog.append(head, body, close);
      document.body.appendChild(dialog);
      if (typeof dialog.showModal === 'function') dialog.showModal();
      else { window.alert(instructions); dialog.remove(); }
    }
    document.addEventListener('click', function (event) {
      const choice = event.target.closest('[data-pelak-platform]');
      if (!choice) return;
      const type = choice.getAttribute('data-pelak-platform');
      closeMenu();
      if (type === 'ios') { event.preventDefault(); openGuide(current().iosTitle, current().iosGuide); window.pelakTrackIosGuide?.(); }
      /* Android: keep the normal download link; no WebView APK or fake app-store link. */
    });
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init, { once:true });
  else init();
})();
