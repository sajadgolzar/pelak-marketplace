import {calculateBodyLoss} from './pelak-body-loss-core.mjs';
import {digits} from './pelak-price-core.mjs';
const $=id=>document.getElementById(id),fmt=n=>new Intl.NumberFormat('fa-IR').format(n),form=$('loss-form'),price=$('healthy-price'),result=$('loss-result'),error=$('loss-error');
function clear(){result.hidden=true;error.hidden=true;}
form.addEventListener('input',clear);form.addEventListener('change',clear);
price.addEventListener('blur',()=>{const v=digits(price.value).replace(/[,٬\s]/g,'');if(/^\d+$/.test(v)&&Number.isSafeInteger(Number(v)))price.value=fmt(Number(v));});
form.addEventListener('submit',e=>{e.preventDefault();clear();try{
 const out=calculateBodyLoss({price:price.value,paint:$('paint-count').value,replaced:$('replace-count').value,structural:$('structure').value==='none'?false:true});
 $('loss-amount').textContent=fmt(out.loss)+' تومان';$('loss-percent').textContent=fmt(out.percent)+'٪';$('remaining').textContent=fmt(out.remaining)+' تومان';result.hidden=false;result.focus();
 }catch(e){error.textContent=e.message;error.hidden=false;}});
$('loss-fields').disabled=false;
