import {detail,headOf} from '../../pelak-public-ads.mjs';
export const onRequestGet=({request,params})=>detail(request,params.id);
export const onRequestHead=context=>headOf(onRequestGet(context));
