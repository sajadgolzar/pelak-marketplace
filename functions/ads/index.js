import {directory,headOf} from '../../pelak-public-ads.mjs';
export const onRequestGet=({request})=>directory(request);
export const onRequestHead=context=>headOf(onRequestGet(context));
