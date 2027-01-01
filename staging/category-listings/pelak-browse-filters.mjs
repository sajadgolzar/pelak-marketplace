import {allBrowseFilterController} from './pelak-all-browse-filter.mjs';
// Capture only public search controls (never form/owner inputs) during a geographic change.
export function captureBrowseFilters(root){
 const out={};const all=allBrowseFilterController(root);if(all)out.allBrowse=all.get().state;
 for(const n of root.querySelectorAll('.pelak-category-catalog-controls :is(input,select),.pelak-storefront-directory-filters :is(input,select),.pelak-paper-job-filters :is(input,select)')){
  if(n.hasAttribute('data-pelak-searchable-query'))continue;const name=n.getAttribute('aria-label');if(name&&typeof n.value==='string')out[name]=n.value.slice(0,120);
 }
 const intent=root.querySelector('[data-intent][aria-pressed=true]')?.dataset.intent;
 if(intent==='offer'||intent==='wanted')out.intent=intent;
 return out;
}
export function restoreBrowseField(field,prior){
 const name=field.getAttribute('aria-label'),value=prior?.[name];if(typeof value!=='string')return;
 if(field.tagName==='SELECT'&&!Array.from(field.options).some(o=>o.value===value))return;
 if(!field.hidden){field.value=value;const EventCtor=field.ownerDocument?.defaultView?.Event;if(EventCtor)field.dispatchEvent(new EventCtor('pelak:searchable-sync'));}
}
