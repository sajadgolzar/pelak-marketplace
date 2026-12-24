// Public browsing is a display projection only: never rewrite an owner's category or review state.
export function storefrontPublicCategory(row){
 return row?.category==='business'&&row?.trade_key==='realestate'?'property':row?.category;
}
export function storefrontPublicScope(query,category){
 if(category==='property')return query.or('category.eq.property,and(category.eq.business,trade_key.eq.realestate)');
 if(category==='business')return query.eq('category','business').or('trade_key.is.null,trade_key.neq.realestate');
 return query.eq('category',category);
}
