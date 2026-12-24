import {sitemap,headOf} from '../pelak-public-ads.mjs';
export const onRequestGet=()=>sitemap();
export const onRequestHead=context=>headOf(onRequestGet(context));
