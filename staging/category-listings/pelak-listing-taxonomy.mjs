import {tradeById} from './pelak-trade-taxonomy.mjs';
export const listingSections=Object.freeze([
 'وسایل نقلیه','املاک','کالای دیجیتال','خانه و آشپزخانه','وسایل شخصی','سرگرمی و فراغت','خوراک و مواد غذایی','خدمات','تجهیزات و صنعتی','استخدام و کاریابی','اجتماعی و نیازمندی‌ها','سایر'
]);
const goodsSections={electronics:'کالای دیجیتال',homegoods:'خانه و آشپزخانه',furniture:'خانه و آشپزخانه',clothes:'وسایل شخصی',jewelry:'وسایل شخصی',stationery:'سرگرمی و فراغت',flowers:'سرگرمی و فراغت',craftshop:'سرگرمی و فراغت',handicrafts:'سرگرمی و فراغت',handwoven:'خانه و آشپزخانه',pottery:'خانه و آشپزخانه',woodcraft:'خانه و آشپزخانه',localcraft:'سرگرمی و فراغت',homecraft:'سرگرمی و فراغت'};
export function listingSection(choice){
 if(['auto','car_wanted','motor','parts'].includes(choice.category))return 'وسایل نقلیه';
 if(choice.category==='property')return 'املاک';
 if(choice.category==='jobs')return 'استخدام و کاریابی';
 if(['newspaper','lost_items','lost_documents','roommates'].includes(choice.category))return 'اجتماعی و نیازمندی‌ها';
 if(choice.category==='other')return 'سایر';
 if(choice.category==='services'){
  if(goodsSections[choice.trade])return goodsSections[choice.trade];
  const group=tradeById[choice.trade]?.group;
  if(group==='food'||choice.trade==='grocery'||choice.trade==='homefood')return 'خوراک و مواد غذایی';
  if(['industry','agri'].includes(group))return 'تجهیزات و صنعتی';
  if(choice.marketGroup==='goods')return 'وسایل شخصی';
  return 'خدمات';
 }
 return 'سایر';
}
export function groupedIntakeChoices(rows){return listingSections.map(label=>({label,choices:rows.filter(c=>listingSection(c)===label)})).filter(x=>x.choices.length);}
