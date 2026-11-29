import {number} from './pelak-price-core.mjs';
export const PLATE_FIELDS=["plate","address","service","proxy","other"];
export function calculatePlateCost(input){
 const breakdown={};
 for(const key of PLATE_FIELDS){const n=number(input[key]);if(!Number.isSafeInteger(n)||n<0||n>1000000000000)throw Error('همه مبلغ‌ها را به تومان و به‌صورت عدد صحیح وارد کن. صفر فقط برای هزینه‌ای است که وجود ندارد.');breakdown[key]=n;}
 const total=Object.values(breakdown).reduce((a,b)=>a+b,0);
 return {breakdown,total};
}
