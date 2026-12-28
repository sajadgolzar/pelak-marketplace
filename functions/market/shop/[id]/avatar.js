import {shopAvatar,pagesRef} from '../../../../pelak-market-public.mjs';
export const onRequest=({request,params})=>pagesRef(request,()=>shopAvatar(params.id));
