import {listingCover} from '../../../pelak-public-ads.mjs';
export const onRequestGet=({request,params})=>{
  const raw=new URL(request.url).searchParams.getAll('photo');
  const index=raw.length===0?0:raw.length===1&&/^[1-8]$/.test(raw[0])?Number(raw[0])-1:-1;
  return listingCover(params.id,undefined,undefined,index,request.method!=='HEAD'&&new URL(request.url).searchParams.get('relay')==='1');
};

// The checked cover handler already returns an empty redirect or error response.
export const onRequestHead=onRequestGet;
