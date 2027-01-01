export function installCategoryFormStyle(doc){
 if(doc.getElementById('pelak-category-owner-form-style'))return;
 const style=doc.createElement('style');style.id='pelak-category-owner-form-style';
 style.textContent=`
 .pelak-store-trade-input{display:grid;grid-template-columns:minmax(0,1fr) 44px;gap:0;align-items:end;min-width:0}.pelak-ad-editor .pelak-store-trade-label{display:grid;gap:3px;min-width:0;margin:0!important}.pelak-store-trade-input input{width:100%;height:46px!important;min-height:44px!important;margin:0!important;padding:9px 10px!important;border:1px solid #ccd8e3!important;border-left:0!important;border-radius:0 12px 12px 0!important;outline:none!important;box-shadow:none!important;background:#fff!important;font-size:16px!important;box-sizing:border-box}.pelak-store-trade-input > button{height:46px!important;min-height:44px!important;font-size:20px!important;color:#436f78!important;background:#fff!important;border:1px solid #ccd8e3!important;border-right:0!important;border-radius:12px 0 0 12px!important;padding:0!important;line-height:1!important;box-sizing:border-box}.pelak-store-trade-input:focus-within input,.pelak-store-trade-input:focus-within > button{border-color:#238451!important}.pelak-store-trade-input > button[aria-expanded=true]{color:#16673d!important}.pelak-store-trade-field .pelak-store-trade-matches button[aria-pressed=true]{background:#e8f4ec!important;color:#16673d!important}.pelak-storefront-editor .pelak-storefront-photo-box{margin-block:10px 0}
.pelak-store-trade-matches{display:grid;grid-template-columns:minmax(0,1fr);gap:2px;max-height:min(34dvh,230px);overflow:auto;overscroll-behavior:contain;touch-action:pan-y;padding:4px;border:1px solid #d5e0eb;border-radius:10px;background:#fff}.pelak-store-trade-matches[hidden]{display:none!important}.pelak-store-trade-matches button{display:grid;gap:2px;text-align:right;background:#fff!important;color:#0b6174!important;border:0!important;border-bottom:1px solid #eef2f4!important;border-radius:5px!important;margin:0!important;padding:8px!important;min-height:44px;font:inherit}.pelak-store-trade-matches button small{color:#526174;font-size:12px;font-weight:400}.pelak-store-trade-hint{margin:0;color:#4f7e87;font-size:12px}.pelak-store-trade-matches p{margin:0;padding:8px;color:#4f7e87}
.pelak-storefront-map{grid-column:1/-1;border:1px solid #d5e0ec;background:linear-gradient(145deg,#f9fbfe,#edf4fa);padding:12px;border-radius:16px;display:grid;gap:8px;min-width:0}
.pelak-storefront-map>p{margin:0;color:#4f7e87;font-size:13px;font-weight:600}
.pelak-storefront-map .pelak-map-launch{background:#087b91!important;color:#fff!important;border-radius:12px;min-height:44px;font-weight:800}
.pelak-storefront-map .pelak-geo-map{display:block;width:100%;height:auto;max-height:360px;background:#e8f4f4;border-radius:14px;border:1px solid #bcd4d7}
.pelak-storefront-map .pelak-geo-panel{display:grid;gap:9px;min-width:0}
.pelak-storefront-map .pelak-geo-map-controls{display:flex;gap:7px;flex-wrap:wrap}
.pelak-storefront-map .pelak-geo-map-controls button{flex:1}
.pelak-storefront-map [hidden],.pelak-storefront-progress[hidden]{display:none!important}
.pelak-storefront-progress{display:flex;justify-content:center;align-items:center;gap:10px;padding:12px;margin:6px 0;background:#e9f2fb;border-radius:12px;color:#1b6d7e;font-weight:800;min-height:48px}
.pelak-storefront-spinner{width:20px;height:20px;flex:0 0 20px;border:2px solid #b8d0e7;border-top-color:#1c6c7c;border-radius:50%;animation:pelak-storefront-spin .75s linear infinite}
@keyframes pelak-storefront-spin{to{transform:rotate(360deg)}}@media(prefers-reduced-motion:reduce){.pelak-storefront-spinner{animation:none}}

.pelak-real-category-dialog.pelak-real-category-dialog--register{width:min(94vw,760px);box-sizing:border-box}
.pelak-owner-shell,.pelak-ad-editor{direction:rtl;min-width:0;width:100%;max-width:760px;margin-inline:auto;box-sizing:border-box;color:#087b91;font:inherit;--p-line:#dae4ee;--p-green:#17683f;--p-muted:#54667c}
.pelak-owner-shell *,.pelak-ad-editor *{box-sizing:border-box;min-width:0}
.pelak-owner-shell [hidden],.pelak-ad-editor [hidden],.pelak-lost-kind-pane[hidden]{display:none!important}.pelak-lost-kind{margin-bottom:9px}.pelak-lost-kind h3{margin:0 0 8px;font-size:15px}
.pelak-owner-shell h1,.pelak-ad-editor h2{margin:0 0 7px;font:inherit;font-weight:850;font-size:clamp(17px,4.4vw,23px);line-height:1.55}
.pelak-ad-editor p,.pelak-owner-shell p{overflow-wrap:anywhere}
.pelak-owner-shell__head{margin-block:0 12px;padding:12px;border:1px solid var(--p-line);border-radius:14px;background:#fff}
.pelak-owner-shell__nav{display:grid;grid-template-columns:minmax(0,1fr);gap:8px;margin:9px 0 0}
.pelak-owner-shell__tabs{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:4px;padding:4px;border:1px solid var(--p-line);border-radius:12px;background:#f3f6fa}
.pelak-owner-shell__tabs button{border:0!important;margin:0!important;background:transparent!important;color:#375e66!important}
.pelak-owner-shell__tabs button[aria-pressed=true]{background:#e5f4ec!important;color:#145634!important;box-shadow:inset 0 0 0 1px #b4d7c3}
.pelak-owner-shell__category{display:grid!important;grid-template-columns:auto minmax(0,1fr);align-items:center;gap:8px;margin:0!important;font-size:13px;font-weight:750}
.pelak-ad-editor form{display:grid;grid-template-columns:minmax(0,1fr);gap:9px;margin:0}
.pelak-ad-editor__progress{margin:0;padding:9px 12px;border-radius:10px;background:#edf2f7;font-weight:800;font-size:13px;color:#145365}
.pelak-ad-editor__wizard-actions{display:grid!important;grid-template-columns:repeat(2,minmax(0,1fr));gap:7px}.pelak-ad-editor__wizard-actions button{width:100%}.pelak-ad-editor__wizard-actions .pelak-ad-editor__primary{background:#16836b!important;border-color:#16836b!important}
.pelak-ad-editor__section{padding:10px;border:1px solid var(--p-line);border-radius:13px;background:#fff}
.pelak-ad-editor__heading{margin:0 0 8px;display:flex;align-items:center;gap:6px;font-size:14px;line-height:1.5;font-weight:800}
.pelak-ad-editor__num{display:inline-grid;width:24px;height:24px;place-items:center;flex:none;border-radius:8px;background:#e8f4ed;color:#17603b;font-size:12px}
.pelak-ad-editor__grid,.pelak-ad-editor__fields{display:grid;grid-template-columns:minmax(0,1fr);gap:8px}
.pelak-ad-editor .pelak-ad-editor__field{display:grid;gap:3px;margin:0!important;font-size:13px;font-weight:700;line-height:1.55}
.pelak-ad-editor .pelak-ad-editor__field--wide,.pelak-ad-editor__hint{grid-column:1/-1}
.pelak-owner-shell__category select,.pelak-ad-editor :is(input:not([type=checkbox]):not([type=file]),select,textarea){
 width:100%;max-width:100%;margin:0!important;border:1px solid #d5e0eb;border-radius:10px;background:#fff;color:#087b91;min-height:44px;padding:8px 10px;font:inherit;font-size:16px}
.pelak-ad-editor textarea{min-height:92px;resize:vertical;line-height:1.65}
.pelak-ad-editor :is(button,input,select,textarea):focus-visible,.pelak-owner-shell :is(button,select):focus-visible{outline:2px solid #27794e;outline-offset:2px}
.pelak-ad-editor__hint,.pelak-owner-shell__status{margin:4px 0 0;color:var(--p-muted);font-size:12px;line-height:1.65}
.pelak-ad-editor__consent{display:grid!important;grid-template-columns:auto minmax(0,1fr);align-items:start;gap:8px;margin:0!important;font-size:13px;line-height:1.6}
.pelak-ad-editor__consent input{inline-size:20px;block-size:20px;min-height:0!important;accent-color:var(--p-green);margin:2px 0}
.pelak-ad-editor__photos{display:flex;gap:7px;flex-wrap:wrap;margin-top:7px}
.pelak-ad-editor__photo{position:relative;display:grid;align-content:start;width:clamp(72px,24vw,100px);padding:4px;border:1px solid var(--p-line);border-radius:10px;overflow:hidden;background:#f6f9fc}
.pelak-ad-editor__photo :is(img,.pelak-ad-editor__placeholder){width:100%;aspect-ratio:1.25;object-fit:cover;border-radius:6px;background:#edf3f7;display:grid;place-items:center;font-size:11px;color:var(--p-muted)}
.pelak-ad-editor__photo button{width:100%;padding:3px!important;font-size:12px!important;margin-top:3px!important}
.pelak-ad-editor__file{position:relative;display:inline-flex!important;align-items:center;justify-content:center;min-height:44px;max-width:100%;width:fit-content;padding:6px 11px;border:1px dashed #88b69f;border-radius:10px;background:#f3fbf7;color:#175d39;font-weight:800;margin:3px 0!important;overflow:hidden}
.pelak-ad-editor__file input{position:absolute;inset:0;width:100%;height:100%;opacity:0;cursor:pointer}
.pelak-ad-editor__file:focus-within{outline:2px solid #27794e;outline-offset:2px}
.pelak-ad-editor__file:has(input:disabled){opacity:.6}
.pelak-ad-editor__actions{display:flex;gap:7px;flex-wrap:wrap;align-items:center}
.pelak-ad-editor button,.pelak-owner-shell__tabs button,.pelak-owner-shell__signin{border:1px solid var(--p-line);background:#f8fafc;color:#1b535e;min-height:44px;border-radius:10px;padding:7px 10px;font:inherit;font-size:13px;font-weight:750;margin:0!important;white-space:normal;line-height:1.45;overflow-wrap:anywhere}
.pelak-ad-editor button.pelak-ad-editor__primary,.pelak-owner-shell__signin{background:var(--p-green)!important;border-color:var(--p-green)!important;color:white!important}
.pelak-ad-editor button:disabled{opacity:.6}
.pelak-ad-editor__message{min-height:0;margin:6px 0;padding:7px 9px;border-radius:8px;background:#f0f7f3;color:#214e38;font-size:13px;line-height:1.6}
.pelak-ad-editor__message{grid-column:1/-1;scroll-margin:10px}
.pelak-ad-editor__message[data-kind=error]{background:#fff1f1;color:#8e2020;border:1px solid #e8b3b3;font-weight:700}
.pelak-required-star{color:#c62828!important;font-weight:800;display:inline;margin-inline-start:3px}
.pelak-contact-notice{margin:6px 0;padding:8px 10px;border-radius:8px;background:#edf3f8;color:#355d65;font-size:13px;line-height:1.75}
.pelak-ad-editor__message[data-kind=busy]{background:#eef4fa;color:#2d7280}
.pelak-ad-editor__message:focus-visible{outline:2px solid currentColor;outline-offset:2px}
.pelak-ad-editor__message:empty,.pelak-owner-shell__status:empty{display:none}
.pelak-ad-editor__preview{padding:11px;border:1px solid #b7d4c2;border-radius:12px;background:#f5fbf7;margin-top:8px}
.pelak-ad-editor__preview h3,.pelak-ad-editor__list-title{margin:0 0 7px;font-size:15px}
.pelak-ad-editor__preview-gallery{display:grid;grid-template-columns:repeat(auto-fill,minmax(78px,1fr));gap:7px;max-width:100%;margin:8px 0;align-items:start}
.pelak-ad-editor__preview-tile{min-width:0;margin:0;padding:4px;border:1px solid var(--p-line);background:#fff;border-radius:9px}
.pelak-ad-editor__preview-frame{aspect-ratio:1.24;display:grid;place-items:center;min-width:0;background:#edf3f7;border-radius:6px;overflow:hidden}
.pelak-ad-editor__preview-frame img,.pelak-ad-editor__preview-frame .pelak-ad-editor__placeholder{display:grid;place-items:center;width:100%;height:100%;min-width:0;object-fit:contain}
.pelak-ad-editor__preview-frame .pelak-ad-editor__placeholder{font-size:11px;color:var(--p-muted);padding:3px;text-align:center;line-height:1.45}
.pelak-ad-editor__preview-tile figcaption{font-size:10px;line-height:1.4;margin-top:3px;color:var(--p-muted);text-align:center;overflow-wrap:anywhere}
.pelak-ad-editor__preview-tile figcaption small{display:block;font-size:10px;line-height:1.35}.pelak-ad-editor__preview-tile figcaption[data-state=uploaded]{color:#17683f}.pelak-ad-editor__preview-tile figcaption[data-state=failed],.pelak-ad-editor__photo-status[data-state=failed]{color:#9e2929}
.pelak-ad-editor__photo-status{margin:4px 0 0;font-size:12px;color:var(--p-muted)}.pelak-ad-editor__photo-status small{font-size:11px}
.pelak-ad-editor__preview p{margin:4px 0;white-space:pre-wrap}
.pelak-ad-editor__preview .pelak-ad-editor__actions{margin-top:8px}
.pelak-category-change-field{display:grid;gap:6px;margin-block:0 4px}.pelak-ad-editor__category-summary{min-height:44px!important;text-align:start!important;width:100%;background:#f5f8fa!important;color:#0b6174!important}.pelak-category-change-field .pelak-ad-editor__field{margin:0!important}.pelak-ad-editor__wizard-actions{display:flex!important}.pelak-ad-editor__wizard-actions button{width:auto;flex:1}
.pelak-ad-editor__draft-options{margin:0;color:var(--p-muted);font-size:12px}.pelak-ad-editor__draft-options summary{padding:9px 3px;cursor:pointer;min-height:36px;font-weight:650}.pelak-ad-editor__draft-options .pelak-ad-editor__actions{padding:3px 0 6px}
.pelak-ad-editor__success{border:1px solid #b7d4c2;border-radius:12px;background:#f5fbf7;padding:15px;display:grid;gap:9px}
.pelak-ad-editor__success h3,.pelak-ad-editor__success p{margin:0}.pelak-ad-editor__success h3{font-size:17px;color:#17683f}.pelak-ad-editor__success .pelak-ad-editor__actions{display:grid;grid-template-columns:1fr;gap:7px}
@media(min-width:420px){.pelak-ad-editor__success .pelak-ad-editor__actions{grid-template-columns:repeat(2,minmax(0,1fr));}}
.pelak-ad-editor__list{display:grid;gap:6px;margin-top:12px}
.pelak-ad-editor__list:empty{display:none}
.pelak-ad-editor__list article{padding:9px;border:1px solid var(--p-line);border-radius:10px;background:white}
.pelak-ad-editor__list article p{margin:0 0 6px;line-height:1.55}
.pelak-ad-editor__list button{margin-inline-end:5px!important}
#pelakStandaloneToolbar .pelak-storefront-register-shortcut{background:#17683f!important;color:#fff!important;font-size:12px!important;font-weight:800!important} .pelak-compact-category-root .pelak-storefront-register[data-pelak-register-proxied]{display:none!important}
.pelak-compact-category-root .pelak-storefront-trade-suggestions:not(:empty):not([hidden]){display:flex!important;flex-wrap:wrap;gap:6px;margin:6px 0}.pelak-storefront-trade-suggestions:empty{display:none!important}
.pelak-storefront-photo-box[hidden],.pelak-storefront-phone-box[hidden],.pelak-storefront-avatar[hidden],.pelak-storefront-directory-filters[hidden]{display:none!important}.pelak-storefront-photo-box,.pelak-storefront-phone-box{display:grid;gap:8px;padding:12px;margin:0 0 12px;border:1px solid #d5e0eb;border-radius:12px;background:#f8fafc;min-width:0}.pelak-storefront-avatar{width:88px;height:88px;border-radius:50%;object-fit:cover;border:1px solid #d5e0eb}.pelak-storefront-photo-box input,.pelak-storefront-phone-box input{width:100%;min-width:0;box-sizing:border-box}.pelak-storefront-phone-box button{min-height:44px}.pelak-storefront-editor [data-state=error]{color:#a12727;background:#fff0ee}.pelak-storefront-editor [data-state=success]{color:#17683f}.pelak-storefront-directory-head{direction:rtl;display:grid;grid-template-columns:minmax(0,1fr);gap:8px;margin:12px 0}.pelak-storefront-directory-head h2{margin:0;font:inherit;font-weight:850;font-size:clamp(17px,4.4vw,23px)}.pelak-storefront-directory-head .pelak-storefront-register{min-height:44px;background:#17683f!important;color:#fff!important;border:1px solid #17683f!important;border-radius:10px;font:inherit;font-weight:750;margin:0!important;padding:8px 12px}.pelak-storefront-directory-filters{display:grid;grid-template-columns:minmax(0,1fr);gap:7px}.pelak-storefront-directory-filters :is(input,select){width:100%;margin:0!important;border:1px solid #d5e0eb;border-radius:10px;background:white;color:#087b91;min-height:44px;padding:8px 10px;font:inherit;font-size:16px;box-sizing:border-box}.pelak-storefront-registration[hidden]{display:none!important}.pelak-storefront-registration{scroll-margin-top:85px}.pelak-storefront-editor{margin-block:12px;scroll-margin-top:85px}.pelak-storefront-editor-head{display:flex;gap:8px;align-items:center;justify-content:space-between;margin-bottom:8px}.pelak-storefront-editor-head h2{margin:0}.pelak-storefront-editor-head button{flex:none}.pelak-storefront-consent{border-top:1px solid var(--p-line);padding-top:10px;margin-top:12px!important}.pelak-storefront-actions button{flex:1}.pelak-storefront-editor select:disabled{background:#edf2f7;color:#52647a}.pelak-storefront-editor .pelak-ad-editor__actions:empty{display:none}
@media(min-width:650px){.pelak-storefront-directory-head{grid-template-columns:1fr auto;align-items:center}.pelak-storefront-directory-filters{grid-column:1/-1;grid-template-columns:repeat(auto-fit,minmax(160px,1fr))}.pelak-ad-editor__grid,.pelak-ad-editor__fields{grid-template-columns:repeat(2,minmax(0,1fr))}.pelak-owner-shell__nav{grid-template-columns:1fr 1fr}.pelak-ad-editor__section{padding:13px}}
`;
 doc.head.append(style);
}

