import {calculateTransfer,TRANSFER_FIELDS} from './pelak-transfer-cost-core.mjs';
import {digits} from './pelak-price-core.mjs';
const $=id=>document.getElementById(id),form=$('transfer-form'),result=$('transfer-result'),error=$('transfer-error'),fmt=n=>new Intl.NumberFormat('fa-IR').format(n),money=n=>fmt(n)+' تومان';
const clear=()=>{result.hidden=true;error.hidden=true;};
form.addEventListener('input',clear);form.addEventListener('change',clear);
for(const key of TRANSFER_FIELDS){const el=$('amount-'+key);el.addEventListener('blur',()=>{const v=digits(el.value).replace(/[,٬\s]/g,'');if(/^\d+$/.test(v)&&Number.isSafeInteger(Number(v)))el.value=fmt(Number(v));});}
const imported=new URLSearchParams(location.search).get('plate');
if(imported!==null&&/^\d{1,13}$/.test(imported)&&Number(imported)<=1000000000000){$('amount-plate').value=fmt(Number(imported));$('import-note').hidden=false;}
form.addEventListener('submit',e=>{e.preventDefault();clear();try{
 const out=calculateTransfer(Object.fromEntries(TRANSFER_FIELDS.map(k=>[k,{amount:$('amount-'+k).value,payer:$('payer-'+k).value}])));
 $('transfer-total').textContent=money(out.total);$('buyer-total').textContent=money(out.buyer);$('seller-total').textContent=money(out.seller);
 for(const k of TRANSFER_FIELDS)$('out-'+k).textContent=money(out.breakdown[k].amount);
 result.hidden=false;result.focus();
 }catch(e){error.textContent=e.message;error.hidden=false;}});
$('transfer-fields').disabled=false;
