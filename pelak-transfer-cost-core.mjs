import {number} from './pelak-price-core.mjs';
export const TRANSFER_FIELDS=Object.freeze(["tax","plate","fines","tolls","document","other"]);
export function calculateTransfer(input){
 let total=0,buyer=0,seller=0;
 const breakdown={};
 for(const key of TRANSFER_FIELDS){
  const amount=number(input[key]?.amount),payer=input[key]?.payer;
  if(!Number.isSafeInteger(amount)||amount<0||amount>1000000000000)throw Error('همه مبلغ‌ها را به تومان و به‌صورت عدد صحیح وارد کن؛ صفر فقط برای هزینه‌ای است که وجود ندارد.');
  if(amount>0&&!['buyer','seller','half'].includes(payer))throw Error('برای هر هزینه غیرصفر، پرداخت‌کننده را مشخص کن.');
  const b=payer==='buyer'?amount:payer==='half'?Math.floor(amount/2):0;
  breakdown[key]={amount,buyer:b,seller:amount-b};total+=amount;buyer+=b;seller+=amount-b;
 }
 return {total,buyer,seller,breakdown};
}
