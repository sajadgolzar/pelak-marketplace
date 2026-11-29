import {DEFAULTS,number} from './pelak-price-core.mjs';
// Scenario for body-condition market depreciation, NOT insurance compensation.
export function calculateBodyLoss(input){
 const price=number(input.price),paint=number(input.paint),replaced=number(input.replaced);
 if(!Number.isSafeInteger(price)||price<=0||price>1000000000000)throw Error('قیمت خودروی سالم را به تومان و به‌صورت عدد صحیح معتبر وارد کن.');
 if(!Number.isInteger(paint)||!Number.isInteger(replaced)||paint<0||replaced<0||paint+replaced>10)throw Error('هر قطعه را یک‌بار بشمار؛ مجموع قطعات باید بین صفر و ۱۰ باشد.');
 if(input.structural!==false)throw Error('برای آسیب شاسی، سقف، ستون یا وضعیت نامشخص، کارشناسی حضوری لازم است.');
 const percent=paint*DEFAULTS.paintPanel+replaced*DEFAULTS.replacedPanel;
 const loss=Math.round(price*percent/100);
 return {price,percent,loss,remaining:price-loss};
}
