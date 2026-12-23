import {marketCover,pagesRef} from '../../../../pelak-market-public.mjs';
export const onRequest=({request,params})=>pagesRef(request,()=>marketCover(params.id));
