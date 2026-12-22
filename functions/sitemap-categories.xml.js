import {marketSitemap,pagesRef} from '../pelak-market-public.mjs';
export const onRequest=({request})=>pagesRef(request,()=>marketSitemap());
