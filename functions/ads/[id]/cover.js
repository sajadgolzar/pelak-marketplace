import {listingCover} from '../../../pelak-public-ads.mjs';
export const onRequestGet=({request,params})=>{
  const query=new URL(request.url).searchParams,raw=query.getAll('photo'),variants=query.getAll('preview');
  const preview=variants.length===1&&/^(320|400|480|640)$/.test(variants[0])?Number(variants[0]):0;
  const index=raw.length===0?0:raw.length===1&&/^[1-8]$/.test(raw[0])?Number(raw[0])-1:-1;
  return listingCover(params.id,undefined,undefined,index,request.method!=='HEAD'&&query.get('relay')==='1',preview,query.getAll('card').length===1&&query.get('card')==='1'?{strict:true,acceptWebp:/image\/webp/i.test(request.headers.get('Accept')||'')}:null);
};

// The checked cover handler already returns an empty redirect or error response.
export const onRequestHead=onRequestGet;
