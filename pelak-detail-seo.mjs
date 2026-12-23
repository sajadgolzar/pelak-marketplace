// Visible public breadcrumbs only; escape characters that can terminate an HTML script.
const site='https://pelakauto.ir';
export function detailBreadcrumbs(category,categoryPath,heading,canonical){
 const items=[['پلاک',site+'/'],[category,site+categoryPath],[heading,canonical]];
 const payload={'@context':'https://schema.org','@type':'BreadcrumbList',itemListElement:items.map(([name,item],i)=>({'@type':'ListItem',position:i+1,name,item}))};
 const json=JSON.stringify(payload).replace(/[<>&\u2028\u2029]/g,c=>'\\u'+c.charCodeAt(0).toString(16).padStart(4,'0'));
 return '<script type="application/ld+json" id="pelak-detail-breadcrumbs">'+json+'</script>';
}
