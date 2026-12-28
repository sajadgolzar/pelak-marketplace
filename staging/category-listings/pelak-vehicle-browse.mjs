// User chooses a vehicle type within the one main category. The specialized
// legacy paths are intentionally kept: their filters, forms and SEO stay intact.
export const vehicleTypeRoutes=Object.freeze({vehicles:'/?pelakCategory=vehicles',auto:'/?pelakCategory=auto',motor:'/motorcycles/'});
export const vehicleTypeLabels=Object.freeze({vehicles:'همه وسایل نقلیه',auto:'خودرو',motor:'موتورسیکلت'});
export function createVehicleTypeFilter(doc,current='vehicles',onChange){
 const select=doc.createElement('select');select.dataset.pelakVehicleType='';select.setAttribute('aria-label','نوع وسیله نقلیه');
 for(const [kind,label] of Object.entries(vehicleTypeLabels)){const option=doc.createElement('option');option.value=kind;option.textContent=label;select.append(option);}
 select.value=Object.hasOwn(vehicleTypeRoutes,current)?current:'vehicles';
 select.addEventListener('change',()=>{const key=select.value;if(!Object.hasOwn(vehicleTypeRoutes,key)||key===current)return;if(onChange)onChange(key);else doc.defaultView.location.assign(vehicleTypeRoutes[key]);});
 return select;
}
