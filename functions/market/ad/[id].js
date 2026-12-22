import {marketDetail,pagesRef} from '../../../pelak-market-public.mjs';
export const onRequest=({request,params})=>pagesRef(request,()=>marketDetail(request,'ad',params.id));
