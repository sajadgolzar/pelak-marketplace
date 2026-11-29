import {calculatePlateCost,PLATE_FIELDS} from './pelak-plate-cost-core.mjs';
import {digits} from './pelak-price-core.mjs';
const $=id=>document.getElementById(id),form=$('plate-form'),result=$('plate-result'),error=$('plate-error'),fmt=n=>new Intl.NumberFormat('fa-IR').format(n)+' تومان';
const clear=()=>{result.hidden=true;error.hidden=true;};
form.addEventListener('input',clear);
for(const field of PLATE_FIELDS){const el=$(field);el.addEventListener('blur',()=>{const v=digits(el.value).replace(/[,٬\s]/g,'');if(/^\d+$/.test(v)&&Number.isSafeInteger(Number(v)))el.value=new Intl.NumberFormat('fa-IR').format(Number(v));});}
form.addEventListener('submit',e=>{e.preventDefault();clear();try{const out=calculatePlateCost(Object.fromEntries(PLATE_FIELDS.map(k=>[k,$(k).value])));$('plate-total').textContent=fmt(out.total);$('transfer-link').href=out.total<=1000000000000?'/transfer-cost/?plate='+encodeURIComponent(out.total):'/transfer-cost/';for(const k of PLATE_FIELDS)$('out-'+k).textContent=fmt(out.breakdown[k]);result.hidden=false;result.focus();}catch(e){error.textContent=e.message;error.hidden=false;}});
$('plate-fields').disabled=false;
